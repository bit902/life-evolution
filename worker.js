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
async function handleApi(request, env) {
  const url = new URL(request.url);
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
  if (url.pathname === "/api/integrations/token" && request.method === "POST") {
    const user = await authUser(request, env);
    if (!user) return json({ error: "请先登录" }, 401);
    const token = "zhu_food_" + bytesToHex(randomBytes(32));
    const tokenHash = await hash(token);
    const now = Date.now();
    await env.DB.prepare("INSERT INTO integration_tokens (user_id,token_hash,created_at) VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET token_hash=excluded.token_hash,created_at=excluded.created_at").bind(user.id,tokenHash,now).run();
    return json({ token, createdAt: now, warning: "此密钥只显示一次，请立即复制并妥善保存。" });
  }
  if (url.pathname === "/api/integrations/token" && request.method === "DELETE") {
    const user = await authUser(request, env);
    if (!user) return json({ error: "请先登录" }, 401);
    await env.DB.prepare("DELETE FROM integration_tokens WHERE user_id = ?").bind(user.id).run();
    return json({ ok: true });
  }
  if (url.pathname === "/api/integrations/food-log" && request.method === "POST") {
    const token = (request.headers.get("authorization") || "").replace(/^Bearer\\s+/i, "");
    if (!token.startsWith("zhu_food_") || token.length > 120) return json({ error: "饮食录入密钥无效" }, 401);
    const tokenHash = await hash(token);
    const user = await env.DB.prepare("SELECT users.id FROM integration_tokens JOIN users ON users.id = integration_tokens.user_id WHERE integration_tokens.token_hash = ?").bind(tokenHash).first();
    if (!user) return json({ error: "饮食录入密钥无效或已撤销" }, 401);
    let body; try { body = await request.json(); } catch { return json({ error: "请求格式无效" }, 400); }
    const date = String(body.date || new Date().toISOString().slice(0,10));
    const mealType = String(body.mealType || "加餐");
    const allowedMeals = ["早餐","午餐","晚餐","加餐"];
    if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(date) || !allowedMeals.includes(mealType)) return json({ error: "日期或餐次无效" }, 400);
    if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > 20) return json({ error: "请提供 1–20 项食物" }, 400);
    const items = body.items.map(item => ({
      id: String(item.id || crypto.randomUUID()).slice(0,80),
      name: String(item.name || "").trim().slice(0,100),
      quantity: String(item.quantity || "").trim().slice(0,80),
      calories: Number(item.calories || 0),
      protein: Number(item.protein || 0),
      carbs: Number(item.carbs || 0),
      fat: Number(item.fat || 0),
      notes: String(item.notes || "").slice(0,240)
    }));
    if (items.some(x => !x.name || ![x.calories,x.protein,x.carbs,x.fat].every(n => Number.isFinite(n) && n >= 0 && n <= 5000))) return json({ error: "食物名称或营养数据无效" }, 400);
    const existing = await env.DB.prepare("SELECT data_json FROM user_data WHERE user_id = ?").bind(user.id).first();
    const data = existing ? JSON.parse(existing.data_json) : { version: 1, days: {}, workouts: [], measurements: [] };
    if (!data || data.version !== 1 || !data.days || typeof data.days !== "object") return json({ error: "账户数据格式不兼容，未写入任何记录" }, 409);
    const day = data.days[date] || (data.days[date] = { protein: 0, water: 0, meals: [], sleep: null, activity: false, sweet: null, avoidOK: false });
    day.foodLogs = Array.isArray(day.foodLogs) ? day.foodLogs : [];
    const ids = new Set(day.foodLogs.map(x => x.id));
    const freshItems = items.filter(x => !ids.has(x.id));
    if (!freshItems.length) return json({ ok: true, duplicate: true, date, added: 0, protein: 0 });
    const protein = freshItems.reduce((sum,x) => sum + x.protein, 0);
    day.foodLogs.push(...freshItems.map(x => ({ ...x, mealType, loggedAt: new Date().toISOString(), source: "ChatGPT" })));
    day.protein = Number(day.protein || 0) + protein;
    day.mealProtein = day.mealProtein || {};
    day.mealProtein[mealType] = Number(day.mealProtein[mealType] || 0) + protein;
    if (!Array.isArray(day.meals)) day.meals = [];
    if (!day.meals.includes(mealType)) day.meals.push(mealType);
    const now = Date.now();
    await env.DB.prepare("INSERT INTO user_data (user_id,data_json,updated_at) VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET data_json=excluded.data_json,updated_at=excluded.updated_at").bind(user.id,JSON.stringify(data),now).run();
    return json({ ok: true, duplicate: false, date, mealType, added: freshItems.length, protein: Math.round(protein*10)/10, dailyProtein: Math.round(day.protein*10)/10, updatedAt: now });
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