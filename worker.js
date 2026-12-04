const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
});
const bytesToHex = (bytes) => [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, "0")).join("");
const randomBytes = (n) => crypto.getRandomValues(new Uint8Array(n));
const hexToBytes = (hex) => new Uint8Array((hex.match(/.{2}/g) || []).map(x => parseInt(x, 16)));
const hash = async (value) => bytesToHex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
const validEmail = email => typeof email === "string" && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
const sameHash = (a, b) => {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
};
const validHex = (value, length) => typeof value === "string" && value.length === length && /^[a-f0-9]+$/i.test(value);
async function authUser(request, env) {
  const token = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token || token.length > 200) return null;
  const tokenHash = await hash(token);
  const row = await env.DB.prepare("SELECT users.id, users.email FROM sessions JOIN users ON users.id = sessions.user_id WHERE sessions.token_hash = ? AND sessions.expires_at > ?").bind(tokenHash, Date.now()).first();
  return row || null;
}
async function foodIntegration(request, env) {
  const token = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!/^[a-f0-9]{64}$/i.test(token)) return null;
  const tokenHash = await hash(token);
  return await env.DB.prepare("SELECT token_hash, integration_id, scope FROM food_integrations WHERE token_hash = ? AND revoked_at IS NULL").bind(tokenHash).first();
}
async function handleFoodApi(request, env, url) {
  if (url.pathname === "/api/food-connect/register" && request.method === "POST") {
    let body; try { body = await request.json(); } catch { return json({ error: "请求格式无效" }, 400); }
    const deviceToken = String(body.deviceToken || "");
    const writerToken = String(body.writerToken || "");
    if (!/^[a-f0-9]{64}$/i.test(deviceToken) || !/^[a-f0-9]{64}$/i.test(writerToken) || deviceToken === writerToken) return json({ error: "连接密钥格式无效" }, 400);
    const integrationId = crypto.randomUUID();
    await env.DB.prepare("INSERT INTO food_integrations (token_hash, integration_id, scope, created_at) VALUES (?, ?, ?, ?)").bind(await hash(deviceToken), integrationId, "device", Date.now()).run();
    await env.DB.prepare("INSERT INTO food_integrations (token_hash, integration_id, scope, created_at) VALUES (?, ?, ?, ?)").bind(await hash(writerToken), integrationId, "writer", Date.now()).run();
    return json({ ok: true });
  }
  if (url.pathname.startsWith("/api/food-")) {
    const integration = await foodIntegration(request, env);
    if (!integration) return json({ error: "连接密钥无效或已撤销" }, 401);
    if (url.pathname === "/api/food-ingest" && request.method === "POST") {
      if (integration.scope !== "writer") return json({ error: "此密钥没有写入权限" }, 403);
      let body; try { body = await request.json(); } catch { return json({ error: "请求格式无效" }, 400); }
      const entry = body && body.entry;
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) return json({ error: "饮食记录格式无效" }, 400);
      const date = String(entry.date || "");
      const meal = String(entry.meal || "");
      const foods = entry.foods;
      const idempotencyKey = String(body.idempotencyKey || "");
      const nutrition = ["calories_kcal", "protein_g", "carbs_g", "fat_g"];
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !["早餐","午餐","晚餐","加餐"].includes(meal)) return json({ error: "日期或餐次无效" }, 400);
      if (!Array.isArray(foods) || foods.length < 1 || foods.length > 20 || foods.some(x => !x || typeof x.name !== "string" || !x.name.trim() || x.name.length > 80)) return json({ error: "食物列表无效" }, 400);
      if (!idempotencyKey || idempotencyKey.length > 100) return json({ error: "缺少幂等键" }, 400);
      for (const key of nutrition) if (!Number.isFinite(Number(entry[key])) || Number(entry[key]) < 0 || Number(entry[key]) > 5000) return json({ error: "营养数据无效：" + key }, 400);
      const id = crypto.randomUUID();
      const payload = JSON.stringify({ id, date, meal, foods: foods.map(x => ({ name: x.name.trim(), quantity: String(x.quantity || "").slice(0, 80) })), calories_kcal: Number(entry.calories_kcal), protein_g: Number(entry.protein_g), carbs_g: Number(entry.carbs_g), fat_g: Number(entry.fat_g), notes: String(entry.notes || "").slice(0, 300) });
      await env.DB.prepare("INSERT INTO food_inbox (id, integration_id, idempotency_key, payload_json, created_at) VALUES (?,?,?,?,?) ON CONFLICT(integration_id,idempotency_key) DO NOTHING").bind(id, integration.integration_id, idempotencyKey, payload, Date.now()).run();
      return json({ ok: true, accepted: true });
    }
    if (url.pathname === "/api/food-inbox" && request.method === "GET") {
      if (integration.scope !== "device") return json({ error: "此密钥没有读取权限" }, 403);
      const rows = await env.DB.prepare("SELECT id, payload_json, created_at FROM food_inbox WHERE integration_id = ? AND consumed_at IS NULL ORDER BY created_at LIMIT 50").bind(integration.integration_id).all();
      return json({ entries: (rows.results || []).map(row => ({ id: row.id, ...JSON.parse(row.payload_json), createdAt: row.created_at })) });
    }
    if (url.pathname === "/api/food-inbox/ack" && request.method === "POST") {
      if (integration.scope !== "device") return json({ error: "此密钥没有确认权限" }, 403);
      let body; try { body = await request.json(); } catch { return json({ error: "请求格式无效" }, 400); }
      if (!Array.isArray(body.ids) || body.ids.length > 50) return json({ error: "确认列表无效" }, 400);
      const now = Date.now();
      for (const id of body.ids) if (typeof id === "string" && id.length <= 64) await env.DB.prepare("UPDATE food_inbox SET consumed_at = ? WHERE id = ? AND integration_id = ? AND consumed_at IS NULL").bind(now, id, integration.integration_id).run();
      return json({ ok: true });
    }
    if (url.pathname === "/api/food-connect/revoke" && request.method === "POST") {
      await env.DB.prepare("UPDATE food_integrations SET revoked_at = ? WHERE integration_id = ?").bind(Date.now(), integration.integration_id).run();
      return json({ ok: true });
    }
  }
  return null;
}
async function handleApi(request, env) {
  const url = new URL(request.url);
  const foodResponse = await handleFoodApi(request, env, url);
  if (foodResponse) return foodResponse;
  if (request.method === "POST" && url.pathname === "/api/auth/register") {
    let body; try { body = await request.json(); } catch { return json({ error: "请求格式无效" }, 400); }
    const email = String(body.email || "").trim().toLowerCase();
    const salt = String(body.salt || "");
    const passwordHash = String(body.passwordHash || "");
    if (!validEmail(email)) return json({ error: "请输入有效邮箱地址" }, 400);
    if (!validHex(salt, 32) || !validHex(passwordHash, 64)) return json({ error: "密码验证数据无效" }, 400);
    const existing = await env.DB.prepare("SELECT id FROM users WHERE email = ?").bind(email).first();
    if (existing) return json({ error: "这个邮箱已经注册，请直接登录" }, 409);
    const id = crypto.randomUUID();
    try {
      await env.DB.prepare("INSERT INTO users (id,email,password_salt,password_hash,created_at) VALUES (?,?,?,?,?)").bind(id,email,salt,passwordHash,Date.now()).run();
    } catch (e) {
      const duplicate = await env.DB.prepare("SELECT id FROM users WHERE email = ?").bind(email).first();
      if (duplicate) return json({ error: "这个邮箱已经注册，请直接登录" }, 409);
      throw e;
    }
    return await issueSession(id, email, env);
  }
  if (request.method === "POST" && url.pathname === "/api/auth/challenge") {
    let body; try { body = await request.json(); } catch { return json({ error: "请求格式无效" }, 400); }
    const email = String(body.email || "").trim().toLowerCase();
    if (!validEmail(email)) return json({ error: "请输入有效邮箱地址" }, 400);
    const user = await env.DB.prepare("SELECT password_salt FROM users WHERE email = ?").bind(email).first();
    return json({ salt: user?.password_salt || bytesToHex(randomBytes(16)) });
  }
  if (request.method === "POST" && url.pathname === "/api/auth/login") {
    let body; try { body = await request.json(); } catch { return json({ error: "请求格式无效" }, 400); }
    const email = String(body.email || "").trim().toLowerCase();
    const passwordHash = String(body.passwordHash || "");
    if (!validEmail(email) || !validHex(passwordHash, 64)) return json({ error: "邮箱或密码不正确" }, 401);
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    const attemptKey = await hash(email + "|" + ip);
    const now = Date.now();
    const attempt = await env.DB.prepare("SELECT attempts,window_started_at,locked_until FROM auth_attempts WHERE attempt_key = ?").bind(attemptKey).first();
    if (attempt?.locked_until > now) return json({ error: "尝试次数过多，请 15 分钟后再试" }, 429);
    const user = await env.DB.prepare("SELECT id,email,password_salt,password_hash FROM users WHERE email = ?").bind(email).first();
    if (!user || !sameHash(passwordHash, user.password_hash)) {
      const inWindow = attempt && now - attempt.window_started_at < 15 * 60 * 1000;
      const attempts = inWindow ? attempt.attempts + 1 : 1;
      const lockedUntil = attempts >= 8 ? now + 15 * 60 * 1000 : 0;
      await env.DB.prepare("INSERT INTO auth_attempts (attempt_key,attempts,window_started_at,locked_until) VALUES (?,?,?,?) ON CONFLICT(attempt_key) DO UPDATE SET attempts=excluded.attempts,window_started_at=excluded.window_started_at,locked_until=excluded.locked_until").bind(attemptKey,attempts,inWindow ? attempt.window_started_at : now,lockedUntil).run();
      return json({ error: "邮箱或密码不正确" }, 401);
    }
    await env.DB.prepare("DELETE FROM auth_attempts WHERE attempt_key = ?").bind(attemptKey).run();
    return await issueSession(user.id, user.email, env);
  }
  if (url.pathname === "/api/auth/me" && request.method === "GET") {
    const user = await authUser(request, env);
    return user ? json({ user: { id: user.id, email: user.email } }) : json({ error: "登录已过期" }, 401);
  }
  if (url.pathname === "/api/auth/logout" && request.method === "POST") {
    const token = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    if (token) await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await hash(token)).run();
    return json({ ok: true });
  }
  if (url.pathname === "/api/sync" && request.method === "GET") {
    const user = await authUser(request, env);
    if (!user) return json({ error: "请先登录" }, 401);
    const row = await env.DB.prepare("SELECT data_json, updated_at FROM user_data WHERE user_id = ?").bind(user.id).first();
    return json({ data: row ? JSON.parse(row.data_json) : null, updatedAt: row?.updated_at || null });
  }
  if (url.pathname === "/api/sync" && request.method === "PUT") {
    const user = await authUser(request, env);
    if (!user) return json({ error: "请先登录" }, 401);
    let body; try { body = await request.json(); } catch { return json({ error: "数据格式无效" }, 400); }
    if (!body || typeof body.data !== "object" || body.data === null || Array.isArray(body.data)) return json({ error: "数据格式无效" }, 400);
    const serialized = JSON.stringify(body.data);
    if (serialized.length > 262144) return json({ error: "数据超过 256 KB 限制" }, 413);
    const now = Date.now();
    await env.DB.prepare("INSERT INTO user_data (user_id,data_json,updated_at) VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET data_json=excluded.data_json, updated_at=excluded.updated_at").bind(user.id,serialized,now).run();
    return json({ ok: true, updatedAt: now });
  }
  return json({ error: "Not found" }, 404);
}
async function issueSession(id, email, env) {
  const token = bytesToHex(randomBytes(32));
  const expires = Date.now() + 30 * 24 * 60 * 60 * 1000;
  await env.DB.prepare("INSERT INTO sessions (token_hash,user_id,expires_at,created_at) VALUES (?,?,?,?)").bind(await hash(token),id,expires,Date.now()).run();
  return json({ token, expiresAt: expires, user: { id, email } });
}

function toBase64(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}
async function runEncryptedBackup(env) {
  if (!env.GITHUB_TOKEN || !env.BACKUP_KEY) {
    console.log("Encrypted backup is not configured; skipping scheduled backup.");
    return;
  }
  if (new TextEncoder().encode(env.BACKUP_KEY).length < 32) throw new Error("BACKUP_KEY must contain at least 32 bytes.");
  const result = await env.DB.prepare("SELECT users.id, users.email, users.password_salt, users.password_hash, user_data.data_json, user_data.updated_at FROM users LEFT JOIN user_data ON user_data.user_id = users.id ORDER BY users.id").all();
  const encoder = new TextEncoder();
  const archive = JSON.stringify({ version: 1, createdAt: new Date().toISOString(), accounts: result.results || [] });
  const archiveBytes = encoder.encode(archive);
  // Keep the encrypted, base64-encoded GitHub Contents API payload below its practical 1 MB limit.
  if (archiveBytes.byteLength > 700 * 1024) throw new Error("Backup archive exceeds the 700 KB safe limit for encrypted GitHub storage.");
  const rawKey = await crypto.subtle.digest("SHA-256", encoder.encode(env.BACKUP_KEY));
  const key = await crypto.subtle.importKey("raw", rawKey, "AES-GCM", false, ["encrypt"]);
  const iv = randomBytes(12);
  const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, archiveBytes);
  const encryptedFile = JSON.stringify({ version: 1, algorithm: "AES-256-GCM", iv: toBase64(iv), ciphertext: toBase64(new Uint8Array(cipher)) });
  const apiUrl = "https://api.github.com/repos/bit902/life-evolution/contents/backups/life-evolution.enc.json";
  const headers = { Authorization: "Bearer " + env.GITHUB_TOKEN, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "life-evolution-backup" };
  const current = await fetch(apiUrl, { headers });
  let sha;
  if (current.ok) sha = (await current.json()).sha;
  else if (current.status !== 404) throw new Error("GitHub backup read failed: " + current.status);
  const content = toBase64(new TextEncoder().encode(encryptedFile));
  const saved = await fetch(apiUrl, { method: "PUT", headers: { ...headers, "content-type": "application/json" }, body: JSON.stringify({ message: "Automated encrypted user data backup", content, ...(sha ? { sha } : {}) }) });
  if (!saved.ok) throw new Error("GitHub backup write failed: " + saved.status);
  const savedResult = await saved.json().catch(() => null);
  const writtenSha = savedResult?.content?.sha;
  if (!writtenSha) throw new Error("GitHub backup write response did not include the saved file SHA.");
  // Re-read the file metadata so a successful PUT is not mistaken for a verified backup.
  const verified = await fetch(apiUrl, { headers, cache: "no-store" });
  if (!verified.ok) throw new Error("GitHub backup verification read failed: " + verified.status);
  const verifiedResult = await verified.json().catch(() => null);
  if (!verifiedResult?.sha || verifiedResult.sha !== writtenSha) {
    throw new Error("GitHub backup verification failed: saved file SHA does not match.");
  }
  console.log("Encrypted GitHub backup verified.", { sha: writtenSha, commit: savedResult?.commit?.sha || null });
}
export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil((async () => {
      await env.DB.prepare("DELETE FROM sessions WHERE expires_at < ?").bind(Date.now()).run();
      await env.DB.prepare("DELETE FROM auth_attempts WHERE window_started_at < ?").bind(Date.now() - 24 * 60 * 60 * 1000).run();
      let lastError;
      for (let attempt = 1; attempt <= 3; attempt++) {
        try {
          await runEncryptedBackup(env);
          return;
        } catch (error) {
          lastError = error;
          console.error("Encrypted backup attempt failed", { attempt, message: String(error?.message || error) });
          if (attempt < 3) await new Promise(resolve => setTimeout(resolve, attempt * 5000));
        }
      }
      throw lastError;
    })().catch(error => console.error("Scheduled maintenance/backup failed after automatic retries", error)));
  },
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) {
      if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: { "access-control-allow-origin": url.origin, "access-control-allow-methods": "GET,POST,PUT,OPTIONS", "access-control-allow-headers": "content-type,authorization" } });
      try { return await handleApi(request, env); }
      catch (error) { console.error("API error", error); return json({ error: "服务器暂时不可用，请稍后重试" }, 500); }
    }
    return env.ASSETS.fetch(request);
  }
};