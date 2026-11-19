(() => {
  'use strict';
  const SESSION_KEY = 'life-evolution-session-v1';
  const DATA_KEY = 'life-evolution-v1';
  const OWNER_KEY = 'life-evolution-account-owner-v1';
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
  const session = () => localStorage.getItem(SESSION_KEY);
  function toHex(bytes) { return [...new Uint8Array(bytes)].map(value => value.toString(16).padStart(2, '0')).join(''); }
  async function derivePassword(password, saltHex) {
    const salt = new Uint8Array((saltHex.match(/.{2}/g) || []).map(value => parseInt(value, 16)));
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 310000 }, key, 256);
    return toHex(bits);
  }
  function showMessage(text, error = true) { message.textContent = text; message.className = error ? 'auth-message error' : 'auth-message'; }
  function setMode(next) {
    mode = next;
    title.textContent = mode === 'login' ? '欢迎回来' : '创建你的账号';
    submit.textContent = mode === 'login' ? '登录人生进化' : '注册并开始进化';
    switcher.textContent = mode === 'login' ? '还没有账号？立即注册' : '已经有账号？返回登录';
    passwordInput.autocomplete = mode === 'login' ? 'current-password' : 'new-password';
    showMessage(mode === 'register' ? '一个邮箱只能注册一个账号。密码至少 10 位。' : '使用注册时的邮箱和密码登录。', false);
  }
  async function api(path, options = {}) {
    const headers = { 'content-type': 'application/json', ...(options.headers || {}) };
    if (session()) headers.authorization = 'Bearer ' + session();
    const response = await fetch(path, { ...options, headers });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error || '请求失败，请稍后重试');
    return body;
  }
  function loadApp(user) {
    screen.hidden = true;
    shell.hidden = false;
    const saveState = document.getElementById('saveState');
    if (saveState) saveState.textContent = '● 云端已同步';
    const accountEmail = document.getElementById('accountEmail');
    const accountStatus = document.getElementById('accountStatus');
    if (accountEmail) accountEmail.textContent = user && user.email ? user.email : '暂时无法读取邮箱';
    if (accountStatus) accountStatus.textContent = user && user.email ? '● 已登录' : '● 登录状态有效';
    const logout = document.getElementById('logoutBtn');
    if (logout && !logout.dataset.bound) {
      logout.dataset.bound = '1';
      logout.addEventListener('click', async () => {
        try {
          const local = JSON.parse(localStorage.getItem(DATA_KEY) || 'null');
          if (local && local.version === 1) await api('/api/sync', { method: 'PUT', body: JSON.stringify({ data: local }) });
          await api('/api/auth/logout', { method: 'POST' });
        } catch {}
        localStorage.removeItem(SESSION_KEY);
        location.reload();
      });
    }
    if (!window.__lifeAppLoaded) {
      window.__lifeAppLoaded = true;
      const script = document.createElement('script');
      script.src = './app.js';
      document.body.appendChild(script);
    }
  }
  async function syncOnLogin(userId) {
    const remote = await api('/api/sync', { method: 'GET' });
    let local = null;
    try { local = JSON.parse(localStorage.getItem(DATA_KEY) || 'null'); } catch {}
    const previousOwner = localStorage.getItem(OWNER_KEY);
    if (remote.data) {
      localStorage.setItem(DATA_KEY, JSON.stringify(remote.data));
    } else if (local && local.version === 1 && (!previousOwner || previousOwner === userId)) {
      await api('/api/sync', { method: 'PUT', body: JSON.stringify({ data: local }) });
    } else if (previousOwner && previousOwner !== userId) {
      localStorage.removeItem(DATA_KEY);
    }
    localStorage.setItem(OWNER_KEY, userId);
  }
  async function enter(token, userId, userEmail) {
    localStorage.setItem(SESSION_KEY, token);
    try {
      await syncOnLogin(userId);
      loadApp({ id: userId, email: userEmail });
    } catch (error) {
      localStorage.removeItem(SESSION_KEY);
      throw error;
    }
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
      await syncOnLogin(me.user.id);
      loadApp(me.user);
    } catch {
      localStorage.removeItem(SESSION_KEY);
      showMessage('登录状态已过期，请重新登录。');
    }
  }
  window.LifeSync = {
    schedule(data) {
      if (!session()) return;
      clearTimeout(window.__lifeSyncTimer);
      window.__lifeSyncTimer = setTimeout(async () => {
        try {
          await api('/api/sync', { method: 'PUT', body: JSON.stringify({ data }) });
          const el = document.getElementById('saveState');
          if (el) el.textContent = '● 云端已同步';
        } catch {
          const el = document.getElementById('saveState');
          if (el) el.textContent = '● 等待同步';
        }
      }, 700);
    }
  };
  boot();
})();