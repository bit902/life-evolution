(() => {
  'use strict';
  const SESSION_KEY = 'life-evolution-session-v1';
  const DATA_KEY = 'zhu-body-recomposition-v1';
  const OWNER_KEY = 'life-evolution-account-owner-v1';
  const LOCAL_UPDATED_KEY = 'life-evolution-local-updated-at-v1';
  const RECOVERY_PREFIX = 'life-evolution-recovery-v1-';
  const screen = document.getElementById('authScreen');
  const form = document.getElementById('authForm');
  const title = document.getElementById('authTitle');
  const submit = document.getElementById('authSubmit');
  const switcher = document.getElementById('authSwitch');
  const message = document.getElementById('authMessage');
  const emailInput = document.getElementById('authEmail');
  const passwordInput = document.getElementById('authPassword');
  const shell = document.querySelector('.app-shell');
  let mode = 'login';
  let busy = false;
  let pendingData = null;
  let syncTimer = null;
  let retryTimer = null;
  let retryDelay = 3000;
  let syncInFlight = null;
  const session = () => localStorage.getItem(SESSION_KEY);
  function toHex(bytes) { return [...new Uint8Array(bytes)].map(value => value.toString(16).padStart(2, '0')).join(''); }
  async function derivePassword(password, saltHex) {
    const salt = new Uint8Array((saltHex.match(/.{2}/g) || []).map(value => parseInt(value, 16)));
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 310000 }, key, 256);
    return toHex(bits);
  }
  function showMessage(text, error = true) { message.textContent = text; message.className = error ? 'auth-message error' : 'auth-message'; }
  function setSaveState(text) {
    const el = document.getElementById('saveState');
    if (el) el.textContent = text;
  }
  function setMode(next) {
    mode = next;
    title.textContent = mode === 'login' ? '欢迎回来' : '创建你的账号';
    submit.textContent = mode === 'login' ? '登录筑' : '注册并开始使用筑';
    switcher.textContent = mode === 'login' ? '还没有账号？立即注册' : '已经有账号？返回登录';
    passwordInput.autocomplete = mode === 'login' ? 'current-password' : 'new-password';
    showMessage(mode === 'register' ? '一个邮箱只能注册一个账号。密码至少 10 位。' : '使用注册时的邮箱和密码登录。', false);
  }
  async function api(path, options = {}) {
    const headers = { 'content-type': 'application/json', ...(options.headers || {}) };
    if (session()) headers.authorization = 'Bearer ' + session();
    const response = await fetch(path, { ...options, headers });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(body.error || '请求失败，请稍后重试');
      error.status = response.status;
      throw error;
    }
    return body;
  }
  function recoveryKey(owner, suffix) {
    return RECOVERY_PREFIX + (owner || 'unknown') + '-' + suffix;
  }
  function saveRecovery(reason, owner, data, raw) {
    const key = recoveryKey(owner, Date.now().toString());
    const snapshot = { version: 1, savedAt: new Date().toISOString(), reason, owner: owner || null };
    if (raw !== undefined && raw !== null) snapshot.raw = raw;
    if (data !== undefined && data !== null) snapshot.data = data;
    localStorage.setItem(key, JSON.stringify(snapshot));
    return key;
  }
  function saveDailyRecovery(data) {
    const owner = localStorage.getItem(OWNER_KEY);
    if (!owner || !data) return;
    const day = new Date().toISOString().slice(0, 10);
    const dailyPrefix = recoveryKey(owner, 'daily-');
    const todayKey = dailyPrefix + day;
    if (!localStorage.getItem(todayKey)) {
      const temporaryKey = saveRecovery('每日自动恢复副本', owner, data);
      const saved = localStorage.getItem(temporaryKey);
      localStorage.setItem(todayKey, saved);
      localStorage.removeItem(temporaryKey);
    }
    const keys = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith(dailyPrefix)) keys.push(key);
    }
    keys.sort();
    while (keys.length > 7) localStorage.removeItem(keys.shift());
  }
  function readLocal() {
    const raw = localStorage.getItem(DATA_KEY);
    if (raw === null) return { raw: null, data: null };
    try {
      const data = JSON.parse(raw);
      if (!data || typeof data !== 'object' || Array.isArray(data) || data.version !== 1) {
        throw new Error('本地数据结构无法识别');
      }
      return { raw, data };
    } catch (error) {
      const blocked = new Error('检测到无法读取的本地数据，已先保存恢复副本。为避免覆盖数据，暂不自动进入系统；请先恢复备份。');
      blocked.fatalDataProtection = true;
      try {
        saveRecovery('本地数据无法解析，登录时保留原始内容', localStorage.getItem(OWNER_KEY), null, raw);
      } catch (backupError) {
        blocked.message = '本地数据无法读取，而且设备空间不足以创建恢复副本。请勿清理浏览器数据；先释放设备空间后重试。';
      }
      throw blocked;
    }
  }
  async function syncOnLogin(userId) {
    const localSnapshot = readLocal();
    let local = localSnapshot.data;
    const previousOwner = localStorage.getItem(OWNER_KEY);
    let localUpdatedAt = Number(localStorage.getItem(LOCAL_UPDATED_KEY) || 0);
    const switchingAccount = Boolean(previousOwner && previousOwner !== userId);
    const legacyUnassigned = !previousOwner && localSnapshot.raw !== null;

    if (switchingAccount) {
      if (localSnapshot.raw !== null) {
        try {
          saveRecovery('切换账号前自动保存上一个账号的本地数据', previousOwner, local);
        } catch (error) {
          const blocked = new Error('无法为上一个账号的数据创建安全副本，已阻止切换账号，避免数据丢失。请先导出数据或释放设备空间。');
          blocked.fatalDataProtection = true;
          throw blocked;
        }
      }
      localStorage.removeItem(DATA_KEY);
      localStorage.removeItem(LOCAL_UPDATED_KEY);
      localStorage.setItem(OWNER_KEY, userId);
      local = null;
      localUpdatedAt = 0;
    }

    let remote;
    try {
      remote = await api('/api/sync', { method: 'GET' });
    } catch (error) {
      if (legacyUnassigned) {
        const blocked = new Error('发现旧版本本地数据，但暂时无法连接云端确认归属。为防止账号间数据混用，已暂停进入；请连接网络后重试。');
        blocked.fatalDataProtection = true;
        throw blocked;
      }
      throw error;
    }

    const hasLocal = local !== null && !switchingAccount;
    const hasRemote = remote.data !== null && remote.data !== undefined;

    if (hasLocal && hasRemote) {
      if (localUpdatedAt > Number(remote.updatedAt || 0)) {
        saveRecovery('上传本地较新数据前保存云端版本', userId, remote.data);
        const saved = await api('/api/sync', { method: 'PUT', body: JSON.stringify({ data: local }) });
        localStorage.setItem(LOCAL_UPDATED_KEY, String(saved.updatedAt || Date.now()));
        localStorage.setItem(DATA_KEY, JSON.stringify(local));
      } else {
        if (JSON.stringify(local) !== JSON.stringify(remote.data)) {
          saveRecovery('采用云端版本前自动保存本地版本', userId, local);
        }
        localStorage.setItem(DATA_KEY, JSON.stringify(remote.data));
        localStorage.setItem(LOCAL_UPDATED_KEY, String(remote.updatedAt || Date.now()));
      }
    } else if (hasRemote) {
      if (legacyUnassigned && local !== null) {
        saveRecovery('旧版本本地数据与云端数据并存，登录时自动保留本地副本', 'legacy', local);
      }
      localStorage.setItem(DATA_KEY, JSON.stringify(remote.data));
      localStorage.setItem(LOCAL_UPDATED_KEY, String(remote.updatedAt || Date.now()));
    } else if (hasLocal || (legacyUnassigned && local !== null)) {
      const saved = await api('/api/sync', { method: 'PUT', body: JSON.stringify({ data: local }) });
      localStorage.setItem(LOCAL_UPDATED_KEY, String(saved.updatedAt || Date.now()));
    } else {
      localStorage.removeItem(DATA_KEY);
      localStorage.removeItem(LOCAL_UPDATED_KEY);
    }

    localStorage.setItem(OWNER_KEY, userId);
    return { synced: true };
  }
  function loadApp(user, syncStatus = '● 云端已同步') {
    screen.hidden = true;
    shell.hidden = false;
    setSaveState(syncStatus);
    const accountEmail = document.getElementById('accountEmail');
    const accountStatus = document.getElementById('accountStatus');
    if (accountEmail) accountEmail.textContent = user && user.email ? user.email : '暂时无法读取邮箱';
    if (accountStatus) accountStatus.textContent = user && user.email ? '● 已登录' : '● 登录状态有效';
    const logout = document.getElementById('logoutBtn');
    if (logout && !logout.dataset.bound) {
      logout.dataset.bound = '1';
      logout.addEventListener('click', async () => {
        if (logout.disabled) return;
        logout.disabled = true;
        logout.textContent = '正在保存…';
        try {
          await window.LifeSync.flush();
          await api('/api/auth/logout', { method: 'POST' });
          localStorage.removeItem(SESSION_KEY);
          location.reload();
        } catch (error) {
          setSaveState('● 云端同步失败');
          alert('退出已暂停：最新数据尚未确认同步成功。请检查网络后重试。你的登录状态和本地数据都已保留。');
          logout.disabled = false;
          logout.textContent = '退出';
        }
      });
    }
    if (!window.__zhuAppReady && !window.__lifeAppLoading) {
      window.__lifeAppLoading = true;
      const script = document.createElement('script');
      script.src = './app.js?v=zhu-training-checkin-20261206-1';
      window.__zhuAppRuntimeError = '';
      if (!window.__zhuRuntimeErrorHooked) {
        window.__zhuRuntimeErrorHooked = true;
        window.addEventListener('error', event => {
          if (event.filename && event.filename.includes('/app.js')) {
            const detail = String(event.message || '未知脚本错误').slice(0, 110);
            window.__zhuAppRuntimeError = detail;
            setSaveState('● 主程序错误：' + detail);
            console.error('[筑] app.js 运行异常', event.error || event.message);
          }
        });
        window.addEventListener('unhandledrejection', event => {
          if (window.__lifeAppLoading) {
            const reason = event.reason;
            const detail = String(reason && reason.message || reason || '异步初始化异常').slice(0, 110);
            window.__zhuAppRuntimeError = detail;
            setSaveState('● 初始化异常：' + detail);
            console.error('[筑] app.js 初始化 Promise 异常', reason);
          }
        });
      }
      script.onload = () => {
        window.__lifeAppLoading = false;
        if (!window.__zhuAppReady) {
          window.__lifeAppLoaded = false;
          const detail = window.__zhuAppRuntimeError;
          setSaveState(detail ? '● 启动失败：' + detail : '● 主程序已下载，但启动未完成（未捕获到具体错误）');
          console.error('[筑] app.js 未完成启动', detail || '未捕获到具体错误');
        } else {
          window.__lifeAppLoaded = true;
          setSaveState('● 页面已就绪');
        }
      };
      script.onerror = () => {
        window.__lifeAppLoading = false;
        window.__lifeAppLoaded = false;
        setSaveState('● 主程序加载失败，请检查网络或部署');
        console.error('[筑] app.js 下载失败');
      };
      document.body.appendChild(script);
    }
  }
  async function enter(token, userId, userEmail) {
    localStorage.setItem(SESSION_KEY, token);
    let syncStatus = '● 云端同步待确认';
    try {
      await syncOnLogin(userId);
      syncStatus = '● 云端已同步';
    } catch (error) {
      if (error.status === 401) {
        localStorage.removeItem(SESSION_KEY);
        throw error;
      }
      if (error.fatalDataProtection) {
        showMessage(error.message);
        return;
      }
      syncStatus = '● 云端暂不可用，本地已保留';
      showMessage('账号已验证，但云端同步暂时失败。当前本地数据不会被覆盖；进入后可稍后重试。', false);
    }
    loadApp({ id: userId, email: userEmail }, syncStatus);
  }
  switcher.addEventListener('click', () => setMode(mode === 'login' ? 'register' : 'login'));
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy) return;
    busy = true; submit.disabled = true;
    try {
      const email = emailInput.value.trim();
      const password = passwordInput.value;
      if (password.length < 10 || password.length > 128) throw new Error('密码长度需为 10–128 位');
      let result;
      if (mode === 'register') {
        const saltBytes = crypto.getRandomValues(new Uint8Array(16));
        const salt = toHex(saltBytes);
        const passwordHash = await derivePassword(password, salt);
        result = await api('/api/auth/register', { method: 'POST', body: JSON.stringify({ email, salt, passwordHash }) });
      } else {
        const challenge = await api('/api/auth/challenge', { method: 'POST', body: JSON.stringify({ email }) });
        const passwordHash = await derivePassword(password, challenge.salt);
        result = await api('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, passwordHash }) });
      }
      passwordInput.value = '';
      await enter(result.token, result.user.id, result.user.email);
    } catch (error) { showMessage(error.message); }
    finally { busy = false; submit.disabled = false; }
  });
  async function boot() {
    setMode('login');
    if (!session()) return;
    try {
      const me = await api('/api/auth/me', { method: 'GET' });
      let syncStatus = '● 云端已同步';
      try {
        await syncOnLogin(me.user.id);
      } catch (error) {
        if (error.status === 401 || error.fatalDataProtection) throw error;
        syncStatus = '● 云端暂不可用，本地已保留';
      }
      loadApp(me.user, syncStatus);
    } catch (error) {
      if (error.status === 401) {
        localStorage.removeItem(SESSION_KEY);
        showMessage('登录状态已过期，请重新登录。');
      } else if (error.fatalDataProtection) {
        showMessage(error.message);
      } else {
        showMessage('暂时无法验证登录或读取数据。请检查网络后重试；本地数据没有被主动清除。');
      }
    }
  }
  async function uploadSnapshot(snapshot) {
    const result = await api('/api/sync', { method: 'PUT', body: JSON.stringify({ data: snapshot }) });
    localStorage.setItem(LOCAL_UPDATED_KEY, String(result.updatedAt || Date.now()));
  }
  function scheduleRetry() {
    if (retryTimer || !session()) return;
    const delay = retryDelay;
    retryDelay = Math.min(5 * 60 * 1000, retryDelay * 2);
    retryTimer = setTimeout(() => {
      retryTimer = null;
      flush().catch(() => {});
    }, delay);
  }
  async function flush() {
    clearTimeout(syncTimer);
    if (syncInFlight) {
      try { await syncInFlight; } catch {}
    }
    if (!pendingData) return;
    const snapshot = pendingData;
    pendingData = null;
    const request = uploadSnapshot(snapshot);
    syncInFlight = request;
    try {
      await request;
      retryDelay = 3000;
      if (pendingData) return await flush();
      setSaveState('● 云端已同步');
    } catch (error) {
      if (!pendingData) pendingData = snapshot;
      setSaveState('● 等待同步，系统将自动重试');
      scheduleRetry();
      throw error;
    } finally {
      if (syncInFlight === request) syncInFlight = null;
    }
  }
  async function refreshRemote() {
    if (!session() || pendingData || syncInFlight) return false;
    const remote = await api('/api/sync', { method: 'GET' });
    const remoteAt = Number(remote.updatedAt || 0);
    const localAt = Number(localStorage.getItem(LOCAL_UPDATED_KEY) || 0);
    if (remote.data && remoteAt > localAt) {
      localStorage.setItem(DATA_KEY, JSON.stringify(remote.data));
      localStorage.setItem(LOCAL_UPDATED_KEY, String(remoteAt));
      window.dispatchEvent(new Event('zhu:data-updated'));
      setSaveState('● 云端已同步');
      return true;
    }
    return false;
  }
  window.LifeSync = {
    schedule(data) {
      if (!session()) return;
      pendingData = JSON.parse(JSON.stringify(data));
      if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
      retryDelay = 3000;
      try {
        saveDailyRecovery(pendingData);
      } catch (error) {
        console.warn('每日自动恢复副本创建失败，云端同步仍会继续', error);
      }
      localStorage.setItem(LOCAL_UPDATED_KEY, String(Date.now()));
      setSaveState('● 正在同步');
      clearTimeout(syncTimer);
      syncTimer = setTimeout(() => { flush().catch(() => {}); }, 700);
    },
    flush,
    refresh: refreshRemote
  };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && pendingData) flush().catch(() => {});
    if (document.visibilityState === 'visible') refreshRemote().catch(() => {});
  });
  window.addEventListener('focus', () => refreshRemote().catch(() => {}));
  window.addEventListener('online', () => {
    if (pendingData) {
      if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
      flush().catch(() => {});
    }
  });
  window.addEventListener('pagehide', () => {
    if (pendingData) flush().catch(() => {});
  });
  boot();
})();