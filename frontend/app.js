'use strict';

/* ──────────────────────────────────────────
   CONSTANTES
────────────────────────────────────────── */
const API      = 'http://localhost:3000';
const WS_URL   = 'ws://localhost:3000/ws';
const TOKEN_KEY = 'chatcollab_token';

/* ──────────────────────────────────────────
   ESTADO
────────────────────────────────────────── */
const state = {
  token:            null,
  user:             null,      // { id, displayName, isGuest }
  rooms:            [],        // [{ id, name, isPublic }]
  currentRoomId:    null,
  ws:               null,
  oldestMsgDate:    null,      // ISO — cursor de paginación
  isLoadingHistory: false,
  msgTimestamps:    [],        // ventana deslizante para rate-limit
  rateLimitBlocked: false,
  unreadRooms:      new Map(), // roomId → count
};

/* ──────────────────────────────────────────
   SELECTORES CACHEADOS
────────────────────────────────────────── */
const $ = id => document.getElementById(id);

const els = {
  viewLogin:       $('view-login'),
  viewChat:        $('view-chat'),
  btnGuest:        $('btn-guest'),
  btnGoogle:       $('btn-google'),
  btnLogout:       $('btn-logout'),
  loginError:      $('login-error'),
  userAvatar:      $('user-avatar'),
  userName:        $('user-display-name'),
  userBadge:       $('user-badge'),
  roomsList:       $('rooms-list'),
  chatRoomName:    $('chat-room-name'),
  chatRoomDesc:    $('chat-room-desc'),
  wsDot:           $('ws-dot'),
  chatPlaceholder: $('chat-placeholder'),
  chatContent:     $('chat-content'),
  messages:        $('messages'),
  msgInput:        $('msg-input'),
  charCount:       $('char-count'),
  btnSend:         $('btn-send'),
  toast:           $('toast'),
};

/* ──────────────────────────────────────────
   INICIALIZACIÓN
────────────────────────────────────────── */
function init() {
  const params = new URLSearchParams(window.location.search);

  // Redirección OAuth exitosa: /chat?token=<JWT>
  const urlToken = params.get('token');
  if (urlToken) {
    sessionStorage.setItem(TOKEN_KEY, urlToken);
    window.history.replaceState({}, '', window.location.pathname);
  }

  // Error OAuth: /login?error=oauth_failed
  if (params.get('error') === 'oauth_failed') {
    showLoginError('No se pudo autenticar con Google. Inténtalo de nuevo.');
    window.history.replaceState({}, '', window.location.pathname);
  }

  const savedToken = sessionStorage.getItem(TOKEN_KEY);
  if (savedToken) {
    state.token = savedToken;
    showChatView();
    connectWS(savedToken);
  } else {
    showLoginView();
  }
}

/* ──────────────────────────────────────────
   VISTAS
────────────────────────────────────────── */
function showLoginView() {
  els.viewLogin.classList.add('active');
  els.viewChat.classList.remove('active');
}

function showChatView() {
  els.viewLogin.classList.remove('active');
  els.viewChat.classList.add('active');
}

function showLoginError(msg) {
  els.loginError.textContent = msg;
  els.loginError.classList.add('show');
}

/* ──────────────────────────────────────────
   AUTH — INVITADO
────────────────────────────────────────── */
async function loginAsGuest() {
  els.btnGuest.classList.add('btn-loading');
  els.btnGuest.disabled = true;
  els.loginError.classList.remove('show');

  try {
    const res = await fetch(`${API}/auth/guest`, { method: 'POST' });

    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error?.message || `Error ${res.status}`);
    }

    const data = await res.json();
    state.token = data.token;
    sessionStorage.setItem(TOKEN_KEY, data.token);
    showChatView();
    connectWS(data.token);

  } catch (err) {
    showLoginError(err.message || 'Error al crear sesión de invitado.');
  } finally {
    els.btnGuest.classList.remove('btn-loading');
    els.btnGuest.disabled = false;
  }
}

/* ──────────────────────────────────────────
   AUTH — GOOGLE OAUTH
────────────────────────────────────────── */
function loginWithGoogle() {
  window.location.href = `${API}/auth/google`;
}

/* ──────────────────────────────────────────
   LOGOUT
────────────────────────────────────────── */
function logout() {
  if (state.ws) {
    state.ws.onclose = null; // evitar loop de re-login
    state.ws.close();
    state.ws = null;
  }
  sessionStorage.removeItem(TOKEN_KEY);
  Object.assign(state, {
    token: null, user: null, rooms: [],
    currentRoomId: null, ws: null, oldestMsgDate: null,
    unreadRooms: new Map(),
  });

  els.roomsList.innerHTML     = '';
  els.messages.innerHTML      = '';
  els.chatContent.style.display   = 'none';
  els.chatPlaceholder.style.display = 'flex';
  els.chatRoomName.textContent = 'Selecciona una sala';
  els.chatRoomDesc.textContent = '';
  setWsDot('disconnected');
  showLoginView();
}

/* ──────────────────────────────────────────
   WEBSOCKET
────────────────────────────────────────── */
function connectWS(token) {
  setWsDot('connecting');

  const ws = new WebSocket(`${WS_URL}?token=${encodeURIComponent(token)}`);
  state.ws = ws;

  ws.addEventListener('open', () => setWsDot('connected'));

  ws.addEventListener('message', (event) => {
    let data;
    try { data = JSON.parse(event.data); }
    catch { return; }
    handleWSMessage(data);
  });

  ws.addEventListener('close', (event) => {
    setWsDot('disconnected');
    if (event.code === 4001 || event.code === 1008) {
      logout();
      showLoginError('Tu sesión expiró. Inicia sesión de nuevo.');
    }
  });

  ws.addEventListener('error', () => setWsDot('disconnected'));
}

function setWsDot(status) {
  els.wsDot.classList.remove('connected', 'connecting', 'disconnected');
  els.wsDot.classList.add(status);
  const labels = { connected: 'Conectado', connecting: 'Conectando…', disconnected: 'Desconectado' };
  els.wsDot.title = labels[status] || '';
}

/* ──────────────────────────────────────────
   MANEJADOR DE MENSAJES WS
────────────────────────────────────────── */
function handleWSMessage(data) {
  switch (data.type) {

    case 'connected':
      state.user  = data.user;
      state.rooms = data.rooms;
      renderUserInfo();
      renderRoomList();
      break;

    case 'message:new':
      if (data.message.roomId === state.currentRoomId) {
        const wasAtBottom = isNearBottom();
        appendMessage(data.message);
        if (wasAtBottom) scrollToBottom();
      } else {
        // Sala distinta → incrementar badge de no leídos
        const prev = state.unreadRooms.get(data.message.roomId) || 0;
        state.unreadRooms.set(data.message.roomId, prev + 1);
        updateRoomUnreadBadge(data.message.roomId);
      }
      break;

    case 'user:joined':
      if (data.roomId === state.currentRoomId)
        appendSystemMessage(`${escapeHtml(data.user.displayName)} se unió a la sala`);
      break;

    case 'user:left':
      if (data.roomId === state.currentRoomId)
        appendSystemMessage(`${escapeHtml(data.user.displayName)} salió de la sala`);
      break;

    case 'error':
      handleWSError(data);
      break;

    case 'pong':
      break;

    default:
      console.warn('[WS] Tipo desconocido:', data.type);
  }
}

function handleWSError(data) {
  if (data.code === 'RATE_LIMITED') {
    activateRateLimitBlock();
    showToast('Estás enviando mensajes muy rápido. Espera un momento.', 'warning');
  } else if (data.code === 'ROOM_FORBIDDEN') {
    showToast('No tienes acceso a esa sala (sala privada).', 'error');
  } else {
    showToast(data.message || `Error: ${data.code}`, 'error');
  }
}

/* ──────────────────────────────────────────
   UI — USER INFO
────────────────────────────────────────── */
function renderUserInfo() {
  if (!state.user) return;
  const { displayName, isGuest } = state.user;
  els.userAvatar.textContent = displayName.charAt(0).toUpperCase();
  els.userName.textContent   = displayName;
  els.userBadge.textContent  = isGuest ? 'Invitado' : 'Autenticado';
  els.userBadge.className    = 'user-badge' + (isGuest ? ' guest' : '');
}

/* ──────────────────────────────────────────
   UI — LISTA DE SALAS
────────────────────────────────────────── */
function renderRoomList() {
  els.roomsList.innerHTML = '';
  state.rooms.forEach(room => {
    const btn = document.createElement('button');
    btn.className = 'room-item';
    btn.dataset.roomId = room.id;
    btn.innerHTML = `
      <span class="room-hash">#</span>
      <span class="room-name">${escapeHtml(room.name)}</span>
      ${!room.isPublic ? '<span class="room-lock" title="Sala privada">🔒</span>' : ''}
    `;
    btn.addEventListener('click', () => joinRoom(room));
    els.roomsList.appendChild(btn);
  });
}

function setActiveRoom(roomId) {
  document.querySelectorAll('.room-item').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.roomId === roomId);
  });
}

/* Badge de no leídos */
function updateRoomUnreadBadge(roomId) {
  const btn = els.roomsList.querySelector(`[data-room-id="${roomId}"]`);
  if (!btn) return;

  btn.querySelector('.room-unread')?.remove();

  const count = state.unreadRooms.get(roomId) || 0;
  if (count > 0) {
    btn.classList.add('unread');
    const badge = document.createElement('span');
    badge.className = 'room-unread';
    badge.textContent = count > 99 ? '99+' : String(count);
    btn.appendChild(badge);
  } else {
    btn.classList.remove('unread');
  }
}

function clearRoomUnread(roomId) {
  state.unreadRooms.delete(roomId);
  updateRoomUnreadBadge(roomId);
}

/* ──────────────────────────────────────────
   UNIRSE A SALA
────────────────────────────────────────── */
function joinRoom(room) {
  if (room.id === state.currentRoomId) return;

  state.currentRoomId = room.id;
  state.oldestMsgDate = null;

  setActiveRoom(room.id);
  clearRoomUnread(room.id);

  els.chatRoomName.textContent = `#${room.name}`;
  els.chatRoomDesc.textContent = room.isPublic ? 'Sala pública' : 'Sala privada';

  els.chatPlaceholder.style.display = 'none';
  els.chatContent.style.display     = 'flex';

  els.messages.innerHTML = '';

  sendWS({ type: 'room:join', roomId: room.id });
  loadHistory(room.id, null);
}

/* ──────────────────────────────────────────
   HISTORIAL DE MENSAJES (REST)
────────────────────────────────────────── */
async function loadHistory(roomId, before) {
  if (state.isLoadingHistory) return;
  state.isLoadingHistory = true;

  const spinner = document.createElement('div');
  spinner.className = 'history-loading';
  spinner.id = 'history-spinner';
  spinner.textContent = 'Cargando mensajes…';
  els.messages.prepend(spinner);

  const params = new URLSearchParams({ limit: '50' });
  if (before) params.set('before', before);

  try {
    const res = await fetch(`${API}/api/rooms/${roomId}/messages?${params}`, {
      headers: { Authorization: `Bearer ${state.token}` },
    });

    spinner.remove();

    if (res.status === 401) { logout(); return; }
    if (res.status === 403) { showToast('No tienes acceso a esa sala.', 'error'); return; }
    if (!res.ok) { showToast('Error cargando el historial.', 'error'); return; }

    const messages = await res.json(); // orden DESC (más reciente primero)

    if (messages.length === 0 && !before) {
      const empty = document.createElement('div');
      empty.className = 'empty-history';
      empty.textContent = '¡No hay mensajes aún. Sé el primero en escribir!';
      els.messages.appendChild(empty);
      return;
    }

    if (messages.length === 0) return;

    // El último elemento del array DESC es el más antiguo
    state.oldestMsgDate = messages[messages.length - 1].createdAt;

    // Invertir a orden cronológico: más viejo primero, más nuevo al final
    const chronological = [...messages].reverse();

    if (!before) {
      // Carga inicial → appendChild mantiene el orden correcto (viejo↑ nuevo↓)
      chronological.forEach(msg => els.messages.appendChild(createMessageEl(msg)));
      scrollToBottom();
    } else {
      // "Cargar más" → insertar mensajes más antiguos ANTES de los existentes
      const prevScrollHeight = els.messages.scrollHeight;
      const prevScrollTop    = els.messages.scrollTop;

      const loadMoreBtn = $('load-more-btn');
      const anchor = loadMoreBtn ? loadMoreBtn.nextSibling : els.messages.firstChild;

      const fragment = document.createDocumentFragment();
      chronological.forEach(msg => fragment.appendChild(createMessageEl(msg)));
      els.messages.insertBefore(fragment, anchor);

      // Mantener posición de scroll (el usuario no salta al inicio)
      els.messages.scrollTop = prevScrollTop + (els.messages.scrollHeight - prevScrollHeight);
    }

    if (messages.length === 50) showLoadMoreBtn();

  } catch {
    spinner.remove();
    showToast('Error al conectar con el servidor.', 'error');
  } finally {
    state.isLoadingHistory = false;
  }
}

function showLoadMoreBtn() {
  if ($('load-more-btn')) return;
  const btn = document.createElement('button');
  btn.id = 'load-more-btn';
  btn.className = 'load-more-btn';
  btn.textContent = '↑ Cargar mensajes anteriores';
  btn.addEventListener('click', () => {
    btn.remove();
    loadHistory(state.currentRoomId, state.oldestMsgDate);
  });
  els.messages.prepend(btn);
}

/* ──────────────────────────────────────────
   RENDERIZAR MENSAJES
────────────────────────────────────────── */
function appendMessage(msg) {
  els.messages.appendChild(createMessageEl(msg));
}

function createMessageEl(msg) {
  const isOwn = state.user && msg.user.id === state.user.id;
  const el = document.createElement('div');
  el.className = `message${isOwn ? ' own' : ''}`;
  el.dataset.msgId = msg.id;

  const timeStr = new Date(msg.createdAt).toLocaleTimeString('es', {
    hour: '2-digit', minute: '2-digit',
  });
  const initial = msg.user.displayName.charAt(0).toUpperCase();

  el.innerHTML = `
    <div class="msg-avatar">${initial}</div>
    <div class="msg-body">
      <div class="msg-header">
        <span class="msg-author">${escapeHtml(msg.user.displayName)}</span>
        <span class="msg-time">${timeStr}</span>
      </div>
      <div class="msg-content">${escapeHtml(msg.content)}</div>
    </div>
  `;
  return el;
}

function appendSystemMessage(text) {
  const el = document.createElement('div');
  el.className = 'system-message';
  el.textContent = text;
  els.messages.appendChild(el);
  scrollToBottom();
}

/* ──────────────────────────────────────────
   ENVIAR MENSAJE
────────────────────────────────────────── */
function trySendMessage() {
  if (state.rateLimitBlocked) return;

  if (!state.currentRoomId) {
    showToast('Selecciona una sala antes de enviar.', 'info');
    return;
  }

  const content = els.msgInput.value.trim();
  if (!content) return;

  if (content.length > 2000) {
    showToast('El mensaje no puede superar los 2000 caracteres.', 'error');
    return;
  }

  // Rate limit cliente: máx 5 mensajes por segundo
  const now = Date.now();
  state.msgTimestamps = state.msgTimestamps.filter(t => now - t < 1000);
  if (state.msgTimestamps.length >= 5) {
    activateRateLimitBlock();
    showToast('Estás enviando demasiado rápido. Espera un momento.', 'warning');
    return;
  }
  state.msgTimestamps.push(now);

  sendWS({ type: 'message:send', content });
  els.msgInput.value = '';
  els.msgInput.style.height = 'auto';
  updateCharCount(0);
  els.msgInput.focus();
}

function activateRateLimitBlock() {
  state.rateLimitBlocked   = true;
  els.msgInput.disabled    = true;
  els.btnSend.disabled     = true;
  setTimeout(() => {
    state.rateLimitBlocked = false;
    els.msgInput.disabled  = false;
    els.btnSend.disabled   = false;
    els.msgInput.focus();
  }, 2000);
}

/* ──────────────────────────────────────────
   WS SEND HELPER
────────────────────────────────────────── */
function sendWS(obj) {
  if (state.ws && state.ws.readyState === WebSocket.OPEN) {
    state.ws.send(JSON.stringify(obj));
  } else {
    showToast('Sin conexión. Recarga la página.', 'error');
  }
}

/* ──────────────────────────────────────────
   SCROLL
────────────────────────────────────────── */
function scrollToBottom() {
  els.messages.scrollTop = els.messages.scrollHeight;
}

function isNearBottom() {
  const m = els.messages;
  return m.scrollHeight - m.scrollTop - m.clientHeight < 80;
}

/* ──────────────────────────────────────────
   CHAR COUNTER
────────────────────────────────────────── */
function updateCharCount(len) {
  if (len === 0) {
    els.charCount.textContent = '';
    els.charCount.className = 'char-count';
    return;
  }
  els.charCount.textContent = `${len}/2000`;
  els.charCount.className = 'char-count'
    + (len > 1800 ? ' limit' : len > 1500 ? ' near' : '');
}

/* ──────────────────────────────────────────
   TOAST
────────────────────────────────────────── */
let toastTimer;
function showToast(msg, type = 'info') {
  clearTimeout(toastTimer);
  els.toast.textContent = msg;
  els.toast.className   = `toast ${type} show`;
  toastTimer = setTimeout(() => els.toast.classList.remove('show'), 3500);
}

/* ──────────────────────────────────────────
   UTILIDADES
────────────────────────────────────────── */
function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/* ──────────────────────────────────────────
   EVENT LISTENERS
────────────────────────────────────────── */
els.btnGuest.addEventListener('click', loginAsGuest);
els.btnGoogle.addEventListener('click', loginWithGoogle);
els.btnLogout.addEventListener('click', logout);

els.msgInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    trySendMessage();
  }
});

els.msgInput.addEventListener('input', () => {
  els.msgInput.style.height = 'auto';
  els.msgInput.style.height = Math.min(els.msgInput.scrollHeight, 120) + 'px';
  updateCharCount(els.msgInput.value.length);
});

els.btnSend.addEventListener('click', trySendMessage);

/* ──────────────────────────────────────────
   ARRANQUE
────────────────────────────────────────── */
init();