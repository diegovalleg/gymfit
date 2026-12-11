import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  signOut
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  initializeFirestore, persistentLocalCache, doc, getDoc, setDoc, collection, query,
  orderBy, limit, getDocs, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";
import { ROUTINE, DAY_NAMES, WEEK_ORDER, ALT_IMG } from "./routine.js";
import { PHRASES, phraseFor } from "./phrases.js";
import { VAPID_PUBLIC } from "./push-config.js";

/* ---------- Firebase ---------- */
const fbApp = initializeApp(firebaseConfig);
const auth = getAuth(fbApp);
const db = initializeFirestore(fbApp, { localCache: persistentLocalCache() });

/* ---------- Estado ---------- */
const DEFAULT_PROFILE = {
  name: 'Diego', weight: 130, startWeight: 130, goalWeight: 100,
  wake: '07:30', sleep: '23:00', waterInterval: 60, gymTime: '07:45', phrasesOn: true
};

const S = {
  user: null, ready: false, tab: 'hoy',
  profile: { ...DEFAULT_PROFILE },
  session: null, water: null, history: [], weights: [],
  pickedDay: null, sheet: null, openHist: null, today: null,
  authMode: 'login', authMsg: '', _t: null, _tickCount: 0
};

const root = document.getElementById('app');

/* ---------- Utilidades ---------- */
const pad = (n) => String(n).padStart(2, '0');
const dateKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const toMin = (t) => { const [h, m] = String(t || '0:0').split(':').map(Number); return h * 60 + (m || 0); };
const minToHHMM = (m) => `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}`;
const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtClock = (ms) => {
  const t = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
};
const fmtMin = (min) => { min = Math.round(min || 0); const h = Math.floor(min / 60), m = min % 60; return h ? `${h} h ${pad(m)} min` : `${m} min`; };
const keyToDate = (key) => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d); };
const prettyDate = (key) => keyToDate(key).toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long' });
const shortDate = (key) => keyToDate(key).toLocaleDateString('es-PE', { weekday: 'short', day: 'numeric', month: 'short' });
const daysAgo = (key) => { const b = new Date(); b.setHours(0, 0, 0, 0); return Math.round((b - keyToDate(key)) / 86400000); };
const uDoc = (...p) => doc(db, 'users', S.user.uid, ...p);
const uCol = (name) => collection(db, 'users', S.user.uid, name);
const clone = (o) => JSON.parse(JSON.stringify(o));

let toastTimer = null;
function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 4000);
}

/* ---------- Carga de datos ---------- */
async function loadAll() {
  S.ready = false;
  render();
  const uid = S.user.uid;
  S.today = dateKey();
  S.pickedDay = null;
  try {
    const ps = await getDoc(doc(db, 'users', uid));
    if (ps.exists() && ps.data().profile) {
      S.profile = { ...DEFAULT_PROFILE, ...ps.data().profile };
      if (!S.profile.v2) {
        if (+S.profile.waterInterval === 90) S.profile.waterInterval = 60;
        S.profile.phrasesOn = true; S.profile.v2 = true;
        setDoc(doc(db, 'users', uid), { profile: clone(S.profile) }, { merge: true });
      }
    } else {
      S.profile = { ...DEFAULT_PROFILE };
      await setDoc(doc(db, 'users', uid), { profile: S.profile, createdAt: serverTimestamp() }, { merge: true });
    }
    const [ss, ws, hs, wq] = await Promise.all([
      getDoc(uDoc('sessions', S.today)),
      getDoc(uDoc('water', S.today)),
      getDocs(query(uCol('sessions'), orderBy('date', 'desc'), limit(90))),
      getDocs(query(uCol('weights'), orderBy('date', 'desc'), limit(90)))
    ]);
    S.session = ss.exists() ? { exercises: {}, ...ss.data() } : null;
    S.water = ws.exists() ? { logs: [], ml: 0, ...ws.data() } : { date: S.today, ml: 0, logs: [] };
    S.history = hs.docs.map((d) => d.data());
    if (S.session) {
      const i = S.history.findIndex((h) => h.date === S.today);
      if (i >= 0) S.history[i] = S.session; else S.history.unshift(S.session);
    }
    S.weights = wq.docs.map((d) => d.data()).reverse();
  } catch (err) {
    console.error(err);
    toast('Error cargando datos: ' + err.message);
    S.water = S.water || { date: S.today, ml: 0, logs: [] };
  }
  await loadPushSub();
  S.ready = true;
  render();
  startTick();
}

/* ---------- Sesión de gym ---------- */
const currentDayIdx = () => S.session?.dayIdx ?? S.pickedDay ?? new Date().getDay();

function ensureSession() {
  if (!S.session) {
    S.session = {
      date: S.today, dayIdx: currentDayIdx(), startedAt: null, endedAt: null,
      durationMin: 0, exercises: {}, cardioDone: false, cardioMin: ''
    };
    S.history.unshift(S.session);
  }
  return S.session;
}

const exDef = (id) => ROUTINE[currentDayIdx()].exercises.find((e) => e.id === id);

function exState(id) {
  const s = ensureSession();
  const d = exDef(id);
  if (!s.exercises[id]) {
    s.exercises[id] = { name: d.name, sets: Array.from({ length: d.sets }, () => ({ kg: '', reps: '' })) };
  }
  return s.exercises[id];
}

let saveTimer = null;
function saveSession(now = false) {
  const s = S.session;
  if (!s) return;
  clearTimeout(saveTimer);
  const run = () => setDoc(uDoc('sessions', s.date), clone(s)).catch((e) => toast('No se pudo guardar: ' + e.message));
  if (now) run(); else saveTimer = setTimeout(run, 700);
}

function lastFor(exId) {
  for (const s of S.history) {
    if (s.date === S.today) continue;
    const e = s.exercises?.[exId];
    if (e?.sets?.some((x) => x.reps)) return { date: s.date, ...e };
  }
  return null;
}

const isSetDone = (x) => !!x && (x.done || String(x.reps ?? '').trim() !== '');
const setsDone = (sets) => (sets || []).filter(isSetDone).length;
const firstIncomplete = (r, s) => r.exercises.find((e) => {
  const sets = s?.exercises?.[e.id]?.sets;
  return setsDone(sets) < (sets?.length || e.sets);
})?.id ?? null;
const sessionVolume = (s) => Object.values(s.exercises || {}).reduce(
  (a, e) => a + (e.sets || []).reduce((b, x) => b + (parseFloat(x.kg) || 0) * (parseFloat(x.reps) || 0), 0), 0);
const sessionSets = (s) => Object.values(s.exercises || {}).reduce((a, e) => a + setsDone(e.sets), 0);
// Calorías estimadas (MET × kg × horas). Pesas en máquinas ≈ 3.5 MET, caminadora inclinada ~5 km/h ≈ 6 MET.
function sessionKcal(sess, nowMs = Date.now()) {
  if (!sess) return 0;
  const kg = parseFloat(S.profile.weight) || 0;
  let total = sess.durationMin || (sess.startedAt && !sess.endedAt ? (nowMs - sess.startedAt) / 60000 : 0);
  const cardio = sess.cardioDone ? (parseFloat(sess.cardioMin) || 0) : 0;
  if (cardio > total) total = cardio;
  const strength = Math.max(0, total - cardio);
  return Math.round(3.5 * kg * (strength / 60) + 6 * kg * (cardio / 60));
}
const isTrained = (s) => !!s && (!!s.startedAt || sessionSets(s) > 0 || s.cardioDone);

/* ---------- Agua ---------- */
function waterTarget() {
  const base = (parseFloat(S.profile.weight) || 0) * 35;
  let extra = 0;
  if (S.session?.durationMin) extra = 500 * Math.max(1, Math.ceil(S.session.durationMin / 60));
  else if (!ROUTINE[currentDayIdx()].rest) extra = 500;
  return Math.round((base + extra) / 50) * 50;
}

function waterSlots() {
  const start = toMin(S.profile.wake) + 30;
  const end = toMin(S.profile.sleep) - 60;
  const step = Math.max(30, parseInt(S.profile.waterInterval, 10) || 90);
  const out = [];
  for (let m = start; m <= end; m += step) out.push(m);
  return out;
}

const waterPerSlot = () => Math.round(waterTarget() / (waterSlots().length || 1) / 50) * 50;
const nextWaterTime = () => waterSlots().find((m) => m > nowMin());

function persistWater() {
  return setDoc(uDoc('water', S.today), clone(S.water)).catch((e) => toast('No se pudo guardar: ' + e.message));
}

/* ---------- Series con tiempo y descanso ---------- */
const restFor = (d) => d?.rest || 60;
const imgFor = (ex, name) => (!name || name === ex.name ? ex.img : ALT_IMG[name]) || null;
let actx = null;
function unlockAudio() {
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume();
  } catch (e) { /* sin audio */ }
}
function beep(times = 3) {
  if (!actx) return;
  const t0 = actx.currentTime + 0.05;
  for (let k = 0; k < times; k++) {
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = 'sine'; o.frequency.value = k === times - 1 ? 1320 : 880;
    g.gain.setValueAtTime(0.0001, t0 + k * 0.35);
    g.gain.exponentialRampToValueAtTime(0.6, t0 + k * 0.35 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + k * 0.35 + 0.28);
    o.connect(g).connect(actx.destination);
    o.start(t0 + k * 0.35); o.stop(t0 + k * 0.35 + 0.3);
  }
  try { navigator.vibrate?.([200, 120, 200, 120, 400]); } catch (e) { /* iOS no vibra */ }
}
let wakeLock = null;
async function keepAwake(on) {
  try {
    if (on && !wakeLock && 'wakeLock' in navigator) {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    } else if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch (e) { /* sin wake lock */ }
}
// Siguiente serie pendiente: primero en el mismo ejercicio, luego en los siguientes
function nextPending(fromExId) {
  const r = ROUTINE[currentDayIdx()];
  const s = S.session;
  const start = Math.max(0, r.exercises.findIndex((e) => e.id === fromExId));
  for (let k = 0; k < r.exercises.length; k++) {
    const e = r.exercises[(start + k) % r.exercises.length];
    const sets = s?.exercises?.[e.id]?.sets || Array.from({ length: e.sets }, () => ({}));
    const i = sets.findIndex((x) => !isSetDone(x));
    if (i >= 0) return { exId: e.id, i };
  }
  return null;
}
const exName = (id) => S.session?.exercises?.[id]?.name || exDef(id)?.name || '';
function fillSet(id, j) {
  const d = exDef(id), st = exState(id), set = st.sets[j];
  const ph = lastFor(id)?.sets?.[j] || {};
  const prev = st.sets[j - 1] || {};
  if (String(set.kg ?? '').trim() === '') set.kg = prev.kg || ph.kg || '';
  if (String(set.reps ?? '').trim() === '') set.reps = String(ph.reps || parseInt(d.reps, 10) || '');
  set.done = true;
  return st;
}
function startRest(id) {
  const secs = restFor(exDef(id));
  S.rest = { until: Date.now() + secs * 1000, total: secs * 1000, next: nextPending(id) };
  S.restDone = null;
}
async function restNotify(nx) {
  try {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    const reg = await navigator.serviceWorker?.getRegistration();
    const body = nx ? `Serie ${nx.i + 1} · ${exName(nx.exId)}` : 'Siguiente ejercicio';
    reg?.showNotification('⏱️ ¡Descanso terminado!', { body, icon: 'icons/icon-192.png', tag: 'descanso', renotify: true });
  } catch (e) { /* sin notificación */ }
}
function refreshBar() {
  const el = document.getElementById('bottomBar');
  if (el) el.innerHTML = bottomBarHTML();
}

const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
function urlB64ToUint8(b64) {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}
async function loadPushSub() {
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    const sub = await reg?.pushManager?.getSubscription();
    S.pushSub = sub ? JSON.stringify(sub) : null;
  } catch (e) { S.pushSub = null; }
}

/* Los recordatorios (agua, frases, gym) llegan como notificaciones del iPhone vía Calendario (.ics). */

function startTick() {
  clearInterval(S._t);
  S._t = setInterval(() => {
    S._tickCount++;
    updateTimer();
    updateRest();
    if (S.ready && dateKey() !== S.today) { loadAll(); return; }
  }, 1000);
}

function updateRest() {
  if (S.work) {
    const w = document.getElementById('workTime'); if (w) w.textContent = fmtClock(Date.now() - S.work.start);
    return;
  }
  if (!S.rest) return;
  const left = S.rest.until - Date.now();
  if (left <= 0) {
    S.restDone = S.rest.next;
    S.rest = null;
    beep();
    restNotify(S.restDone);
    if (S.restDone) refreshBar(); else { refreshBar(); toast('Descanso terminado'); }
    return;
  }
  const t = document.getElementById('restTime'); if (t) t.textContent = fmtClock(left);
  const f = document.getElementById('restFill'); if (f) f.style.width = Math.min(100, (left / S.rest.total) * 100) + '%';
}

function updateTimer() {
  const s = S.session;
  if (!s?.startedAt || s.endedAt) return;
  const t = fmtClock(Date.now() - s.startedAt);
  const k = document.getElementById('kcalLive'); if (k) k.textContent = `~${sessionKcal(s)} kcal`;
  const a = document.getElementById('timer'); if (a) a.textContent = t;
  const b = document.getElementById('chipTimer'); if (b) b.textContent = '● ' + t;
}

/* ---------- Calendario (.ics) para avisos con la app cerrada ---------- */
const icsText = (t) => String(t).replace(/\\/g, '\\\\').replace(/[,;]/g, (c) => '\\' + c).replace(/\n/g, '\\n');

function buildICS() {
  const p = S.profile, now = new Date();
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//GymFit//Diego//ES', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:GymFit'];
  const BYDAY = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
  const ymd = (d) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
  const ev = (uid, date, mins, summary, desc, rrule) => {
    L.push(
      'BEGIN:VEVENT', `UID:${uid}@gymfit-diego`, `DTSTAMP:${stamp}`,
      `DTSTART:${ymd(date)}T${pad(Math.floor(mins / 60))}${pad(mins % 60)}00`, 'DURATION:PT5M',
      `RRULE:${rrule}`, `SUMMARY:${icsText(summary)}`, `DESCRIPTION:${icsText(desc)}`, 'TRANSP:TRANSPARENT',
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsText(summary)}`, 'TRIGGER:PT0M', 'END:VALARM',
      'END:VEVENT'
    );
  };
  const per = waterPerSlot();
  const goal = `Meta de agua ~${(waterTarget() / 1000).toFixed(1)} L. Regístralo en GymFit.`;
  const slots = waterSlots();
  // Una frase distinta para cada hora de cada día de la semana (se repite cada semana)
  for (let k = 0; k < 7; k++) {
    const d = new Date(now); d.setDate(now.getDate() + k);
    const wd = d.getDay();
    slots.forEach((m, i) => {
      const phrase = p.phrasesOn !== false ? PHRASES[(wd * slots.length + i) % PHRASES.length] : '';
      const summary = phrase ? `💧 ${per} ml · ${phrase}` : `💧 Agua · ${per} ml`;
      ev(`agua-${BYDAY[wd]}-${i}`, d, m, summary, goal, `FREQ=WEEKLY;BYDAY=${BYDAY[wd]}`);
    });
    if (!ROUTINE[wd].rest) {
      ev(`gym-${BYDAY[wd]}`, d, toMin(p.gymTime), `🏋️ Hora del gym · ${ROUTINE[wd].title}`, 'Abre GymFit y empieza tu entrenamiento.', `FREQ=WEEKLY;BYDAY=${BYDAY[wd]}`);
    }
  }
  L.push('END:VCALENDAR');
  return L.join('\r\n');
}

function downloadICS() {
  const blob = new Blob([buildICS()], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'gymfit-recordatorios.ics';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/* ---------- Iconos ---------- */
const ICON = {
  hoy: '<svg viewBox="0 0 24 24"><path d="M6.5 6.5v11M17.5 6.5v11M3 9v6M21 9v6M6.5 12h11"/></svg>',
  agua: '<svg viewBox="0 0 24 24"><path d="M12 3s6 6.6 6 11a6 6 0 0 1-12 0c0-4.4 6-11 6-11z"/></svg>',
  historial: '<svg viewBox="0 0 24 24"><path d="M4 19V9M10 19V5M16 19v-7M22 19H2"/></svg>',
  perfil: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M7 4v16l13-8z"/></svg>',
  stop: '<svg viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>',
  swap: '<svg viewBox="0 0 24 24"><path d="M8 3 4 7l4 4"/><path d="M4 7h16"/><path d="m16 21 4-4-4-4"/><path d="M20 17H4"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M5 12h14"/><path d="M12 5v14"/></svg>',
  minus: '<svg viewBox="0 0 24 24"><path d="M5 12h14"/></svg>',
  info: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>',
  walk: '<svg viewBox="0 0 24 24"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>',
  timer: '<svg viewBox="0 0 24 24"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2"/><path d="M9 2h6"/></svg>',
  chevron: '<svg viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg>',
  flame: '<svg viewBox="0 0 24 24"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.4-.5-2-1-3-1-2.1-.2-4 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.2.4-2.3 1-3a2.5 2.5 0 0 0 2.5 2.5z"/></svg>',
  bell: '<svg viewBox="0 0 24 24"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a2 2 0 0 0 3.4 0"/></svg>',
  calendar: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>'
};
const I = (name) => `<span class="ic" aria-hidden="true">${ICON[name]}</span>`;

/* ---------- Vistas ---------- */
const LEVEL_CLASS = { 'Muy fácil': 'lv0', 'Fácil': 'lv1', 'Medio': 'lv2', 'Intenso': 'lv3' };
const dayChips = (r) => `<span class="tag">${esc(r.type || '')}</span><span class="tag ${LEVEL_CLASS[r.level] || ''}">${esc(r.level || '')}</span>`;

function render() {
  if (!S.user) { root.innerHTML = viewAuth(); return; }
  if (!S.ready) { root.innerHTML = '<div class="loading">Cargando tus datos…</div>'; return; }
  const views = { hoy: viewHoy, agua: viewAgua, historial: viewHistorial, perfil: viewPerfil };
  root.innerHTML = `${viewHeader()}<main id="main">${views[S.tab]()}</main><div id="bottomBar">${bottomBarHTML()}</div>${viewNav()}${S.sheet ? viewSheet() : ''}${S.summary && S.session?.endedAt ? viewSummary() : ''}`;
  updateTimer();
}

function viewAuth() {
  const reg = S.authMode === 'register';
  return `
  <div class="auth">
    <div class="brand"><div class="logo">${ICON.hoy}</div><h1>GymFit</h1><p class="muted">Rutina, pesos y agua en un solo lugar.</p></div>
    <form class="card" data-submit="${reg ? 'register' : 'login'}">
      <label>Usuario<input name="user" type="text" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" required></label>
      <label>Contraseña<input name="password" type="password" autocomplete="${reg ? 'new-password' : 'current-password'}" minlength="6" required></label>
      ${reg ? '<p class="muted small">Mínimo 6 caracteres.</p>' : ''}
      ${S.authMsg ? `<p class="msg">${esc(S.authMsg)}</p>` : ''}
      <button class="btn primary block" type="submit">${reg ? 'Crear cuenta' : 'Entrar'}</button>
      <div class="auth-links">
        ${reg ? '<button type="button" class="link" data-action="authMode" data-mode="login">Ya tengo cuenta</button>'
              : '<button type="button" class="link" data-action="authMode" data-mode="register">Crear cuenta (solo la primera vez)</button>'}
      </div>
    </form>
  </div>`;
}

function viewHeader() {
  const s = S.session;
  const live = s?.startedAt && !s.endedAt;
  return `
  <header class="top">
    <div>
      <div class="hello">Hola, ${esc(S.profile.name)}</div>
      <div class="muted small cap">${prettyDate(S.today)}</div>
    </div>
    ${live ? '<button class="chip live" id="chipTimer" data-action="tab" data-tab="hoy">● 00:00</button>' : ''}
  </header>`;
}

function viewNav() {
  const items = [['hoy', 'Hoy'], ['agua', 'Agua'], ['historial', 'Progreso'], ['perfil', 'Perfil']];
  return `<nav class="nav">${items.map(([k, l]) =>
    `<button class="${S.tab === k ? 'on' : ''}" data-action="tab" data-tab="${k}">${ICON[k]}<span>${l}</span></button>`).join('')}</nav>`;
}

function timerBlockHTML() {
  const s = S.session;
  if (!s?.startedAt) {
    return `<button class="btn primary block big" data-action="start">${I('play')} Empezar entrenamiento</button>`;
  }
  if (!s.endedAt) {
    return `<div class="live-row">
      <div><div class="label">Tiempo en el gym</div><div class="timer" id="timer">00:00</div><div class="kcal-live" id="kcalLive">~${sessionKcal(s)} kcal</div></div>
      <button class="btn danger" data-action="finish">${I('stop')} Terminar</button>
    </div>
    <button class="link-btn" data-action="resetTimer">${I('timer')} Reiniciar cronómetro a 0</button>`;
  }
  return `<div class="done-box">${I('check')}<div><b>Entrenamiento guardado</b><small>${fmtMin(s.durationMin)} · ~${sessionKcal(s)} kcal · ${sessionSets(s)} series · ${Math.round(sessionVolume(s)).toLocaleString('es-PE')} kg movidos</small></div></div>
          <div class="row2">
            <button class="btn ghost" data-action="showSummary">Ver resumen</button>
            <button class="btn ghost" data-action="resume">Reanudar</button>
          </div>`;
}

function viewHoy() {
  const dayIdx = currentDayIdx();
  const r = ROUTINE[dayIdx];
  const s = S.session;
  const locked = !!s?.startedAt;
  const nxt = nextWaterTime();
  const wt = waterTarget();
  const pctW = Math.min(100, Math.round((S.water.ml / wt) * 100));
  const totalSets = r.exercises.reduce((a, e) => a + (s?.exercises?.[e.id]?.sets?.length || e.sets), 0);
  const doneSets = r.exercises.reduce((a, e) => a + setsDone(s?.exercises?.[e.id]?.sets), 0);
  const pct = totalSets ? Math.round((doneSets / totalSets) * 100) : 0;
  const openId = S.openEx === undefined || S.openEx === null ? firstIncomplete(r, s) : S.openEx;

  const exCards = r.exercises.map((ex, i) => {
    const se = s?.exercises?.[ex.id];
    const name = se?.name || ex.name;
    const sets = se?.sets || Array.from({ length: ex.sets }, () => ({ kg: '', reps: '' }));
    const last = lastFor(ex.id);
    const done = setsDone(sets);
    const complete = done >= sets.length;
    const open = openId === ex.id;
    const img = imgFor(ex, name);
    const best = last ? Math.max(0, ...last.sets.filter(isSetDone).map((x) => parseFloat(x.kg) || 0)) : 0;
    const tSecs = sets.reduce((a, x) => a + (x.secs || 0), 0);
    const sub = `${sets.length} × ${esc(ex.reps)} · desc. ${restFor(ex)} s${best ? ` · última ${best} kg` : ''}${tSecs ? ` · tiempo ${fmtClock(tSecs * 1000)}` : ''}`;
    const repsGoal = parseInt(ex.reps, 10) || '';
    return `
    <article class="card ex ${complete ? 'complete' : ''} ${open ? 'open' : ''}">
      <button class="ex-row" data-action="toggleEx" data-ex="${ex.id}" aria-expanded="${open}">
        ${img ? `<img class="thumb" src="img/${img}-0.jpg" alt="" loading="lazy" width="56" height="56">` : `<span class="thumb ph">${i + 1}</span>`}
        <span class="ex-title"><b>${esc(name)}</b><small>${sub}</small></span>
        <span class="status ${complete ? 'ok' : ''}" aria-label="${done} de ${sets.length} series hechas">${complete ? I('check') : `${done}/${sets.length}`}</span>
      </button>
      ${open ? `
      <div class="ex-body">
        ${img ? `
        <div class="ex-img" role="img" aria-label="Cómo se hace: ${esc(name)}">
          <img src="img/${img}-0.jpg" alt="" loading="lazy">
          <img src="img/${img}-1.jpg" alt="" loading="lazy" class="b">
        </div>` : ''}
        ${(() => {
          const working = S.work?.exId === ex.id;
          const nextI = sets.findIndex((x) => !isSetDone(x));
          if (working) return `<button class="btn primary block set-go live" data-action="finishSet">${I('check')} Terminé la serie ${S.work.i + 1}</button>`;
          if (nextI < 0) return '';
          return `<button class="btn primary block set-go" data-action="startSet" data-ex="${ex.id}" data-i="${nextI}">${I('play')} Comenzar serie ${nextI + 1}<small>descanso ${restFor(ex)} s</small></button>`;
        })()}
        ${name !== ex.name ? `<p class="swapped">${I('swap')} En vez de ${esc(ex.name)}</p>` : ''}
        ${ex.tip ? `<p class="tip">${I('info')}<span>${esc(ex.tip)}</span></p>` : ''}
        <div class="sets" role="table" aria-label="Series de ${esc(name)}">
          <div class="set-row head" role="row"><span>#</span><span>Antes</span><span>Kg</span><span>Reps</span><span class="sr">Hecho</span></div>
          ${sets.map((st, j) => {
            const ph = last?.sets?.[j] || {};
            const ok = isSetDone(st);
            return `<div class="set-row ${ok ? 'ok' : ''}" role="row">
              <span class="set-n">${j + 1}${st.secs ? `<small>${fmtClock(st.secs * 1000)}</small>` : ''}</span>
              <span class="prev">${ph.reps ? `${ph.kg || 0}×${ph.reps}` : '—'}</span>
              <input type="number" inputmode="decimal" step="0.5" min="0" aria-label="Kg serie ${j + 1}" data-ex="${ex.id}" data-i="${j}" data-f="kg" value="${esc(st.kg)}" placeholder="${esc(ph.kg || '0')}">
              <input type="number" inputmode="numeric" min="0" aria-label="Repeticiones serie ${j + 1}" data-ex="${ex.id}" data-i="${j}" data-f="reps" value="${esc(st.reps)}" placeholder="${esc(ph.reps || repsGoal)}">
              <button class="set-check ${ok ? 'on' : ''}" data-action="checkSet" data-ex="${ex.id}" data-i="${j}" aria-pressed="${ok}" aria-label="Marcar serie ${j + 1} como hecha">${I('check')}</button>
            </div>`;
          }).join('')}
        </div>
        <div class="ex-actions">
          <button class="btn ghost sm" data-action="addSet" data-ex="${ex.id}">${I('plus')} Serie</button>
          <button class="btn ghost sm" data-action="delSet" data-ex="${ex.id}">${I('minus')} Serie</button>
          <button class="btn ghost sm" data-action="swap" data-ex="${ex.id}">${I('swap')} Cambiar</button>
        </div>
      </div>` : ''}
    </article>`;
  }).join('');

  return `
  <section class="card hero">
    <div class="hero-top">
      <span class="eyebrow">${DAY_NAMES[dayIdx]}</span>
      <div class="tags">${dayChips(r)}</div>
    </div>
    <h1>${esc(r.title)}</h1>
    ${r.exercises.length ? `
    <div class="progress" aria-label="Progreso: ${doneSets} de ${totalSets} series">
      <div class="progress-meta"><span><b>${doneSets}</b> de ${totalSets} series</span><span>${pct}%</span></div>
      <div class="bar accent"><div style="width:${pct}%"></div></div>
    </div>` : ''}
    <div id="timerBlock">${timerBlockHTML()}</div>
  </section>

  ${r.exercises.length ? `<h2 class="section-title">Ejercicios</h2>${exCards}` : ''}

  <section class="card cardio">
    <div class="cardio-head">${I('walk')}<div><b>Cardio</b><small>${esc(r.cardio)}</small></div></div>
    <div class="cardio-row">
      <label class="check"><input type="checkbox" data-change="cardioDone" ${s?.cardioDone ? 'checked' : ''}> Hecho</label>
      <label class="min-input"><input type="number" inputmode="numeric" min="0" data-field="cardioMin" value="${esc(s?.cardioMin || '')}" placeholder="0" aria-label="Minutos de cardio"> min</label>
    </div>
  </section>

  ${s?.startedAt && !s.endedAt ? `
  <button class="btn danger block big finish-all" data-action="finish">${I('stop')} Terminar entrenamiento</button>
  <p class="muted small center">Puedes terminar aunque te falten ejercicios. Verás tu resumen.</p>` : ''}

  <section class="card week">
    <h2 class="section-title in">Tu semana</h2>
    ${WEEK_ORDER.map((i) => {
      const w = ROUTINE[i];
      const isToday = i === new Date().getDay();
      const open = S.previewDay === i;
      return `<div class="week-item ${open ? 'open' : ''}">
      <button class="week-row ${i === dayIdx ? 'on' : ''}" data-action="previewDay" data-day="${i}" aria-expanded="${open}" ${i === dayIdx ? 'aria-current="true"' : ''}>
        <span class="wd">${DAY_NAMES[i].slice(0, 3)}${isToday ? '<i class="dot" aria-label="hoy"></i>' : ''}</span>
        <span class="wt">${esc(w.title)}</span>
        <span class="tag ${LEVEL_CLASS[w.level] || ''}">${esc(w.level || '')}</span>
        <span class="chev">${ICON.chevron}</span>
      </button>
      ${open ? `<div class="week-preview">
        ${w.exercises.length ? w.exercises.map((e) => `
          <div class="pv-row">
            ${e.img ? `<img src="img/${e.img}-0.jpg" alt="" loading="lazy" width="48" height="48">` : '<span class="pv-ph"></span>'}
            <span><b>${esc(e.name)}</b><small>${e.sets} × ${esc(e.reps)} · descanso ${restFor(e)} s</small></span>
          </div>`).join('') : ''}
        <div class="pv-cardio">${I('walk')}<span>${esc(w.cardio)}</span></div>
        ${i !== dayIdx ? (locked
          ? '<p class="muted small">Ya empezaste el entrenamiento de hoy.</p>'
          : `<button class="btn ghost block" data-action="pickWeekDay" data-day="${i}">Hacer esta rutina hoy</button>`) : '<p class="muted small">Es la rutina que estás haciendo hoy.</p>'}
      </div>` : ''}
      </div>`;
    }).join('')}
    <p class="muted small">Toca un día para ver sus ejercicios.</p>
  </section>

  <section class="card quick-water">
    <button class="qw-info" data-action="tab" data-tab="agua">
      <span class="qw-ic">${ICON.agua}</span>
      <span><b>${(S.water.ml / 1000).toFixed(1)} / ${(wt / 1000).toFixed(1)} L</b><small>${nxt !== undefined ? 'Próximo aviso ' + minToHHMM(nxt) : 'Meta del día'}</small></span>
    </button>
    <button class="btn water-sm" data-action="water" data-ml="250">${I('plus')} 250 ml</button>
    <div class="bar water"><div style="width:${pctW}%"></div></div>
  </section>

  <section class="card quote" aria-label="Frase de esta hora">
    <span class="q-mark" aria-hidden="true">“</span>
    <p>${esc(phraseFor(new Date()))}</p>
  </section>`;
}

function bottomBarHTML() {
  if (S.work) {
    return `<div class="rest-bar work" role="timer">
      <div class="rest-in">
        <span class="pulse" aria-hidden="true"></span>
        <span class="bar-label"><small>Serie ${S.work.i + 1} · ${esc(exName(S.work.exId))}</small><b id="workTime">${fmtClock(Date.now() - S.work.start)}</b></span>
        <button class="btn primary bar-cta" data-action="finishSet">${I('check')} Terminé</button>
      </div>
    </div>`;
  }
  if (S.rest) {
    const left = Math.max(0, S.rest.until - Date.now());
    const pct = Math.min(100, (left / S.rest.total) * 100);
    const nx = S.rest.next;
    return `<div class="rest-bar" role="timer">
      <div class="rest-fill" id="restFill" style="width:${pct}%"></div>
      <div class="rest-in">
        ${I('timer')}
        <span class="bar-label"><small>Descanso${nx ? ` · sigue serie ${nx.i + 1} de ${esc(exName(nx.exId))}` : ''}</small><b id="restTime">${fmtClock(left)}</b></span>
        <button class="rest-btn" data-action="restAdj" data-s="-15" aria-label="Quitar 15 segundos">−15</button>
        <button class="rest-btn" data-action="restAdj" data-s="15" aria-label="Agregar 15 segundos">+15</button>
        <button class="rest-btn skip" data-action="restSkip">Saltar</button>
      </div>
    </div>`;
  }
  if (S.restDone) {
    const nx = S.restDone;
    return `<div class="rest-bar ready" role="alert">
      <div class="rest-in">
        <span class="bar-label"><small>¡Descanso terminado!</small><b>Serie ${nx.i + 1} · ${esc(exName(nx.exId))}</b></span>
        <button class="btn primary bar-cta" data-action="startSet" data-ex="${nx.exId}" data-i="${nx.i}">${I('play')} Comenzar</button>
        <button class="rest-btn" data-action="readyClose" aria-label="Cerrar">✕</button>
      </div>
    </div>`;
  }
  return '';
}

function viewSummary() {
  const s = S.session;
  const r = ROUTINE[s.dayIdx ?? currentDayIdx()];
  const rows = r.exercises.map((e) => {
    const se = s.exercises?.[e.id];
    const sets = se?.sets || Array.from({ length: e.sets }, () => ({}));
    const done = setsDone(sets);
    const best = Math.max(0, ...sets.filter(isSetDone).map((x) => parseFloat(x.kg) || 0));
    const state = done >= sets.length ? 'full' : done > 0 ? 'part' : 'none';
    const label = state === 'full' ? 'Completo' : state === 'part' ? `${done} de ${sets.length}` : 'No hecho';
    return `<li class="sum-row ${state}">
      <span class="sum-ic">${state === 'none' ? I('minus') : I('check')}</span>
      <span class="sum-name"><b>${esc(se?.name || e.name)}</b><small>${done ? `${done} ${done === 1 ? 'serie' : 'series'}${best ? ` · máx ${best} kg` : ''}` : 'Sin series'}</small></span>
      <span class="sum-state">${label}</span>
    </li>`;
  }).join('');
  const total = r.exercises.reduce((a, e) => a + (s.exercises?.[e.id]?.sets?.length || e.sets), 0);
  const done = sessionSets(s);
  const pct = total ? Math.round((done / total) * 100) : 100;
  const head = pct >= 100 ? '¡Entrenamiento completo!' : pct >= 50 ? '¡Buen trabajo hoy!' : 'Lo importante es que viniste';
  return `
  <div class="summary" role="dialog" aria-label="Resumen del entrenamiento">
    <div class="summary-in">
      <div class="sum-top">
        <span class="sum-badge">${I('check')}</span>
        <h2>${head}</h2>
        <p class="muted">${esc(r.title)} · ${prettyDate(s.date)}</p>
      </div>
      <div class="sum-stats">
        <div><b>${fmtMin(s.durationMin)}</b><span>tiempo</span></div>
        <div><b>~${sessionKcal(s)}</b><span>kcal</span></div>
        <div><b>${done}/${total}</b><span>series (${pct}%)</span></div>
        <div><b>${Math.round(sessionVolume(s)).toLocaleString('es-PE')}</b><span>kg movidos</span></div>
      </div>
      <h3 class="section-title in">Ejercicios</h3>
      <ul class="sum-list">${rows}
        ${s.cardioDone ? `<li class="sum-row full"><span class="sum-ic">${I('walk')}</span><span class="sum-name"><b>Cardio</b><small>${s.cardioMin ? s.cardioMin + ' min' : 'Hecho'}</small></span><span class="sum-state">Completo</span></li>` : ''}
      </ul>
      <p class="sum-quote">“${esc(phraseFor(new Date()))}”</p>
      <button class="btn primary block big" data-action="closeSummary">Listo</button>
    </div>
  </div>`;
}

function viewSheet() {
  const d = exDef(S.sheet.exId);
  const cur = S.session?.exercises?.[S.sheet.exId]?.name || d.name;
  const opts = [d.name, ...d.alts];
  return `
  <div class="sheet-bg" data-action="closeSheet">
    <div class="sheet" data-action="noop" role="dialog" aria-label="Cambiar máquina">
      <div class="grab"></div>
      <h3>¿No encuentras la máquina?</h3>
      <p class="muted small">Elige otra que trabaja el mismo músculo.</p>
      <div class="opts">
      ${opts.map((o) => {
        const im = imgFor(d, o);
        return `<button class="opt ${o === cur ? 'on' : ''}" data-action="pickAlt" data-name="${esc(o)}">
          ${im ? `<img src="img/${im}-0.jpg" alt="" loading="lazy" width="64" height="48">` : '<span class="opt-ph"></span>'}
          <span>${esc(o)}${o === d.name ? '<small>Original</small>' : ''}</span>
          ${o === cur ? I('check') : ''}
        </button>`;
      }).join('')}
      </div>
      <button class="btn ghost block" data-action="closeSheet">Cerrar</button>
    </div>
  </div>`;
}

function viewAgua() {
  const t = waterTarget(), ml = S.water.ml, pct = Math.min(1, ml / t);
  const R = 88, C = 2 * Math.PI * R;
  const nxt = nextWaterTime();
  const trainExtra = t - Math.round(S.profile.weight * 35 / 50) * 50;
  const logs = [...S.water.logs].reverse();
  return `
  <section class="card center">
    <div class="ring-wrap">
      <svg class="ring" viewBox="0 0 200 200">
        <circle cx="100" cy="100" r="${R}" class="ring-bg"/>
        <circle cx="100" cy="100" r="${R}" class="ring-fg" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - pct)}" transform="rotate(-90 100 100)"/>
      </svg>
      <div class="ring-label"><b>${(ml / 1000).toFixed(2)} L</b><span>de ${(t / 1000).toFixed(1)} L</span></div>
    </div>
    ${ml >= t ? `<p class="ok">${I('check')} ¡Meta de agua cumplida!</p>` : `<p class="muted">Te faltan <b>${((t - ml) / 1000).toFixed(1)} L</b> · próximo aviso ${nxt !== undefined ? minToHHMM(nxt) : 'mañana'}</p>`}
    <div class="water-btns">
      <button class="btn water" data-action="water" data-ml="250">+250 ml<small>vaso</small></button>
      <button class="btn water" data-action="water" data-ml="500">+500 ml<small>botella</small></button>
      <button class="btn water" data-action="water" data-ml="750">+750 ml<small>tomatodo</small></button>
    </div>
    ${logs.length ? '<button class="link" data-action="waterUndo">Deshacer último</button>' : ''}
  </section>

  <section class="card">
    <h3>¿Cómo se calcula?</h3>
    <ul class="list">
      <li>${S.profile.weight} kg × 35 ml = <b>${(S.profile.weight * 35 / 1000).toFixed(2)} L</b></li>
      <li>Entrenamiento: <b>+${(Math.max(0, trainExtra) / 1000).toFixed(1)} L</b> (500 ml por hora de gym)</li>
      <li>Avisos cada ${S.profile.waterInterval} min · ~${waterPerSlot()} ml por aviso</li>
    </ul>
  </section>

  ${logs.length ? `<section class="card"><h3>Hoy</h3><ul class="list">${logs.map((l) =>
    `<li><span>${new Date(l.t).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' })}</span><b>${l.ml > 0 ? '+' : ''}${l.ml} ml</b></li>`).join('')}</ul></section>` : ''}

  <section class="card">
    <h3>Tips</h3>
    <ul class="list tips">
      <li>Al despertar: un vaso grande antes del gym (entrenas en ayunas).</li>
      <li>Deja un tomatodo de 1 L en tu escritorio y rellénalo 3 veces en el día.</li>
      <li>Si te da antojo de gaseosa o algo salado, primero un vaso de agua: muchas veces es sed.</li>
      <li>Reparte el agua en el día; no más de ~1 L por hora. Baja el ritmo 1 h antes de dormir.</li>
    </ul>
  </section>`;
}

function viewHistorial() {
  const hist = S.history.filter(isTrained);
  const last7 = hist.filter((h) => daysAgo(h.date) < 7);
  const mins7 = last7.reduce((a, h) => a + (h.durationMin || 0), 0);
  const trainedSet = new Set(hist.map((h) => h.date));

  let streak = 0;
  for (let i = trainedSet.has(S.today) ? 0 : 1; i < 400; i++) {
    const d = new Date(); d.setDate(d.getDate() - i);
    const k = dateKey(d);
    if (trainedSet.has(k)) streak++;
    else if (new Date(d).getDay() === 0) continue; // el domingo de descanso no rompe la racha
    else break;
  }

  const strip = Array.from({ length: 14 }, (_, i) => {
    const d = new Date(); d.setDate(d.getDate() - (13 - i));
    const k = dateKey(d);
    return `<div class="day ${trainedSet.has(k) ? 'on' : ''} ${k === S.today ? 'today' : ''}"><span>${'DLMMJVS'[d.getDay()]}</span><i></i></div>`;
  }).join('');

  return `
  <section class="stats">
    <div class="stat"><b>${last7.length}</b><span>días esta semana</span></div>
    <div class="stat"><b>${fmtMin(mins7)}</b><span>en el gym (7 días)</span></div>
    <div class="stat"><b>${last7.reduce((a, h) => a + sessionKcal(h), 0).toLocaleString('es-PE')}</b><span>kcal (7 días)</span></div>
    <div class="stat"><b class="flame">${I('flame')}${streak}</b><span>días de racha</span></div>
  </section>

  <section class="card"><h3>Últimos 14 días</h3><div class="strip">${strip}</div></section>

  <section class="card">
    <h3>Peso corporal</h3>
    ${weightChart()}
  </section>

  <section class="card">
    <h3>Entrenamientos</h3>
    ${hist.length ? hist.map((h) => {
      const open = S.openHist === h.date;
      return `
      <div class="hist ${open ? 'open' : ''}">
        <button class="hist-row" data-action="histToggle" data-date="${h.date}">
          <div><b class="cap">${shortDate(h.date)}</b><div class="muted small">${esc(ROUTINE[h.dayIdx]?.title || '')}</div></div>
          <div class="right"><b>${h.durationMin ? fmtMin(h.durationMin) : (h.startedAt && !h.endedAt ? 'en curso' : '—')}</b><div class="muted small">~${sessionKcal(h)} kcal · ${sessionSets(h)} ${sessionSets(h) === 1 ? "serie" : "series"}</div></div>
        </button>
        ${open ? `<div class="hist-detail">${Object.values(h.exercises || {}).filter((e) => setsDone(e.sets)).map((e) =>
          `<div><b>${esc(e.name)}</b><div class="muted small">${e.sets.filter((x) => x.reps).map((x) => `${x.kg || 0} kg × ${x.reps}`).join(' · ')}</div></div>`).join('')
          || '<p class="muted small">Sin series anotadas.</p>'}${h.cardioDone ? `<div>Cardio ${h.cardioMin ? h.cardioMin + ' min' : 'hecho'}</div>` : ''}</div>` : ''}
      </div>`;
    }).join('') : '<p class="muted">Aún no hay entrenamientos. ¡Hoy es el día 1!</p>'}
  </section>`;
}

function weightChart() {
  const w = S.weights;
  const p = S.profile;
  const cur = w.at(-1)?.kg ?? p.weight;
  const lost = (p.startWeight - cur);
  const toGo = cur - p.goalWeight;
  const head = `<div class="w-head"><div><b>${cur} kg</b><span class="muted small"> actual</span></div>
    <div class="muted small">${lost > 0 ? `−${lost.toFixed(1)} kg desde el inicio · ` : ''}faltan ${Math.max(0, toGo).toFixed(1)} kg para ${p.goalWeight}</div></div>`;
  if (w.length < 2) return head + '<p class="muted small">Registra tu peso en Perfil (1 vez por semana, mismo día y en ayunas) para ver la gráfica.</p>';
  const W = 320, H = 130, P = 14;
  const ks = w.map((x) => x.kg);
  const min = Math.min(...ks) - 1, max = Math.max(...ks) + 1;
  const y = (v) => P + (max - v) * (H - 2 * P) / (max - min);
  const pts = w.map((x, i) => [P + i * (W - 2 * P) / (w.length - 1), y(x.kg)]);
  return `${head}
  <svg viewBox="0 0 ${W} ${H}" class="chart">
    <polyline points="${pts.map((q) => q.join(',')).join(' ')}" class="line"/>
    ${pts.map((q, i) => `<circle cx="${q[0]}" cy="${q[1]}" r="3.5" class="dot"><title>${w[i].date}: ${w[i].kg} kg</title></circle>`).join('')}
  </svg>
  <div class="chart-x muted small"><span>${shortDate(w[0].date)}</span><span>${shortDate(w.at(-1).date)}</span></div>`;
}

function viewPerfil() {
  const p = S.profile;
  return `
  <form class="card" data-submit="addWeight">
    <h3>Registrar peso</h3>
    <div class="inline">
      <input name="kg" type="number" inputmode="decimal" step="0.1" min="30" max="300" placeholder="${p.weight}" required>
      <button class="btn primary" type="submit">Guardar</button>
    </div>
    <p class="muted small">Tu meta de agua se recalcula con este peso.</p>
  </form>

  <form class="card" data-submit="saveProfile">
    <h3>Mis datos</h3>
    <div class="grid2">
      <label>Nombre<input name="name" value="${esc(p.name)}"></label>
      <label>Peso meta (kg)<input name="goalWeight" type="number" step="0.5" value="${p.goalWeight}"></label>
      <label>Peso inicial (kg)<input name="startWeight" type="number" step="0.1" value="${p.startWeight}"></label>
      <label>Aviso de gym<input name="gymTime" type="time" value="${p.gymTime}"></label>
      <label>Me levanto<input name="wake" type="time" value="${p.wake}"></label>
      <label>Me duermo<input name="sleep" type="time" value="${p.sleep}"></label>
      <label class="span2">Aviso de agua y frase cada
        <select name="waterInterval">${[45, 60, 75, 90, 120].map((v) => `<option value="${v}" ${+p.waterInterval === v ? 'selected' : ''}>${v === 60 ? '1 hora' : v + ' min'}</option>`).join('')}</select>
      </label>
      <label class="span2 check"><input type="checkbox" name="phrasesOn" ${p.phrasesOn !== false ? 'checked' : ''}> Frases motivadoras en los avisos</label>
    </div>
    <button class="btn primary block" type="submit">Guardar cambios</button>
  </form>

  <section class="card">
    <h3>Notificaciones de GymFit</h3>
    <p class="muted small">Agua + frase cada hora (8:00 a 22:00) y la hora del gym de lunes a sábado. Llegan al iPhone aunque la app esté cerrada.</p>
    ${!isStandalone() ? `<p class="warn">Primero agrega GymFit a la pantalla de inicio (Compartir → Agregar a inicio) y ábrela desde el icono.</p>` : ''}
    ${S.pushSub ? `
      <p class="ok-line">${I('check')} Notificaciones activadas en este iPhone</p>
      ${S.showPushKey ? `
      <ol class="steps">
        <li>Toca <b>Copiar código</b>.</li>
        <li>Abre <b>github.com/diegovalleg/gymfit/settings/secrets/actions</b> → <b>New repository secret</b>.</li>
        <li>Name: <b>PUSH_SUBSCRIPTION</b> · Secret: pega el código → <b>Add secret</b>.</li>
      </ol>
      <button class="btn primary block" data-action="copyPush">${I('check')} Copiar código</button>` : `<button class="link-btn" data-action="showPushKey">Ver código para GitHub</button>`}
    ` : `<button class="btn primary block" data-action="enablePush" ${isStandalone() ? '' : 'disabled'}>${I('bell')} Activar notificaciones</button>`}
    <button class="link-btn" data-action="ics">${I('calendar')} Alternativa: usar el Calendario</button>
  </section>

  <button class="btn ghost block" data-action="logout">Cerrar sesión</button>
  <p class="muted small center">Usuario: ${esc(userName(S.user.email))}</p>`;
}

/* ---------- Acciones ---------- */
const AUTH_ERR = {
  'auth/invalid-credential': 'Usuario o contraseña incorrectos.',
  'auth/wrong-password': 'Usuario o contraseña incorrectos.',
  'auth/user-not-found': 'Ese usuario no existe. Usa "Crear cuenta".',
  'auth/invalid-email': 'Usuario no válido: usa solo letras y números.',
  'auth/email-already-in-use': 'Ese usuario ya existe. Usa "Ya tengo cuenta".',
  'auth/weak-password': 'La contraseña debe tener al menos 6 caracteres.',
  'auth/too-many-requests': 'Demasiados intentos. Espera un momento.',
  'auth/network-request-failed': 'Sin conexión a internet.',
  'auth/credential-already-in-use': 'Ese correo ya está usado en otra cuenta.',
  'auth/admin-restricted-operation': 'Falta activar el acceso anónimo en Firebase.'
};
// "diego" → "diego@gymfit.app" (Firebase necesita formato de correo)
const toEmail = (u) => { u = String(u).trim().toLowerCase(); return u.includes('@') ? u : `${u}@gymfit.app`; };
const userName = (email) => String(email || '').replace(/@gymfit\.app$/, '');
const authFail = (e) => { S.authMsg = AUTH_ERR[e.code] || e.message; render(); };

const ACTIONS = {
  noop() {},
  tab(el) { S.tab = el.dataset.tab; S.sheet = null; render(); window.scrollTo(0, 0); },
  authMode(el) { S.authMode = el.dataset.mode; S.authMsg = ''; render(); },

  start() {
    unlockAudio(); keepAwake(true);
    const s = ensureSession();
    s.dayIdx = currentDayIdx();
    s.startedAt = Date.now();
    s.endedAt = null;
    saveSession(true);
    render();
  },
  finish() {
    const s = S.session;
    s.endedAt = Date.now();
    s.durationMin = Math.max(1, Math.round((s.endedAt - s.startedAt) / 60000));
    S.work = null; S.rest = null; S.restDone = null; keepAwake(false);
    S.summary = true;
    saveSession(true);
    render();

  },
  resetTimer() {
    const s = S.session;
    if (!s?.startedAt || s.endedAt) return;
    s.startedAt = Date.now();
    saveSession(true);
    updateTimer();
    toast('Cronómetro en 0 · ¡a darle!');
  },
  showSummary() { S.summary = true; render(); },
  closeSummary() { S.summary = false; render(); window.scrollTo(0, 0); },
  resume() { S.session.endedAt = null; saveSession(true); render(); },

  toggleEx(el) {
    const id = el.dataset.ex;
    const r = ROUTINE[currentDayIdx()];
    const current = S.openEx === undefined || S.openEx === null ? firstIncomplete(r, S.session) : S.openEx;
    S.openEx = current === id ? '__none__' : id;
    render();
    if (S.openEx === id) requestAnimationFrame(() => el.closest('.ex')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  },
  checkSet(el) {
    const s = ensureSession();
    const id = el.dataset.ex, j = +el.dataset.i;
    const st = exState(id);
    const set = st.sets[j];
    unlockAudio();
    if (isSetDone(set)) {
      set.done = false; set.reps = ''; delete set.secs;
    } else {
      fillSet(id, j);
      if (!s.startedAt) { s.dayIdx = currentDayIdx(); s.startedAt = Date.now(); keepAwake(true); }
      if (S.work?.exId === id && S.work.i === j) S.work = null;
      startRest(id);
      if (setsDone(st.sets) >= st.sets.length) S.openEx = null;
    }
    saveSession();
    render();
  },
  startSet(el) {
    const s = ensureSession();
    const id = el.dataset.ex, j = +el.dataset.i;
    unlockAudio();
    if (!s.startedAt) { s.dayIdx = currentDayIdx(); s.startedAt = Date.now(); saveSession(true); }
    keepAwake(true);
    exState(id);
    S.rest = null; S.restDone = null;
    S.work = { exId: id, i: j, start: Date.now() };
    S.openEx = id;
    render();
  },
  finishSet() {
    if (!S.work) return;
    const { exId, i, start } = S.work;
    const st = fillSet(exId, i);
    st.sets[i].secs = Math.round((Date.now() - start) / 1000);
    S.work = null;
    startRest(exId);
    if (setsDone(st.sets) >= st.sets.length) S.openEx = null;
    saveSession();
    render();
  },
  readyClose() { S.restDone = null; refreshBar(); },
  restAdj(el) {
    if (!S.rest) return;
    const d = parseInt(el.dataset.s, 10) * 1000;
    S.rest.until += d; S.rest.total = Math.max(S.rest.total + d, 1000);
    updateRest();
  },
  restSkip() { if (!S.rest) return; S.restDone = S.rest.next; S.rest = null; refreshBar(); },
  addSet(el) {
    const st = exState(el.dataset.ex);
    const last = st.sets.at(-1) || { kg: '', reps: '' };
    st.sets.push({ kg: last.kg, reps: '' });
    saveSession(); render();
  },
  delSet(el) {
    const st = exState(el.dataset.ex);
    if (st.sets.length > 1) st.sets.pop();
    saveSession(); render();
  },
  swap(el) { S.sheet = { exId: el.dataset.ex }; render(); },
  pickAlt(el) {
    const st = exState(S.sheet.exId);
    st.name = el.dataset.name;
    S.sheet = null;
    saveSession(); render();
    toast('Ejercicio cambiado ✓');
  },
  closeSheet() { S.sheet = null; render(); },

  async water(el) {
    const ml = parseInt(el.dataset.ml, 10);
    S.water.ml += ml;
    S.water.logs.push({ t: Date.now(), ml });
    render();
    await persistWater();
    if (S.water.ml >= waterTarget() && S.water.ml - ml < waterTarget()) toast('🎉 ¡Meta de agua cumplida!');
  },
  async waterUndo() {
    const l = S.water.logs.pop();
    if (l) S.water.ml = Math.max(0, S.water.ml - l.ml);
    render();
    await persistWater();
  },

  previewDay(el) {
    const d = +el.dataset.day;
    S.previewDay = S.previewDay === d ? null : d;
    render();
    if (S.previewDay === d) requestAnimationFrame(() => root.querySelector(`[data-action="previewDay"][data-day="${d}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  },
  pickWeekDay(el) {
    if (S.session?.startedAt) return;
    S.pickedDay = +el.dataset.day;
    S.openEx = null;
    S.previewDay = null;
    if (S.session) { S.session.dayIdx = S.pickedDay; S.session.exercises = {}; saveSession(); }
    render(); window.scrollTo({ top: 0, behavior: 'smooth' });
  },
  histToggle(el) { S.openHist = S.openHist === el.dataset.date ? null : el.dataset.date; render(); },

  ics() { downloadICS(); },
  async enablePush() {
    try {
      if (!('Notification' in window) || !('PushManager' in window)) {
        toast('Este iPhone no permite notificaciones web. Actualiza a iOS 16.4 o más y abre GymFit desde el icono.'); return;
      }
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') { toast('Permiso denegado. Actívalo en Ajustes → Notificaciones → GymFit.'); return; }
      const reg = await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) ||
        await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64ToUint8(VAPID_PUBLIC) });
      S.pushSub = JSON.stringify(sub);
      S.showPushKey = true;
      await setDoc(doc(db, 'users', S.user.uid), { push: { sub: S.pushSub, at: Date.now() } }, { merge: true });
      reg.showNotification('GymFit', { body: 'Notificaciones activadas ✓', icon: 'icons/icon-192.png' });
      render();
    } catch (e) { toast('No se pudo activar: ' + e.message); }
  },
  showPushKey() { S.showPushKey = true; render(); },
  async copyPush() {
    try { await navigator.clipboard.writeText(S.pushSub); toast('Código copiado ✓ Pégalo en GitHub'); }
    catch (e) { toast('No se pudo copiar'); }
  },
  async logout() { clearInterval(S._t); await signOut(auth); }
};

const SUBMITS = {
  async login(f) {
    try { await signInWithEmailAndPassword(auth, toEmail(f.user.value), f.password.value); } catch (e) { authFail(e); }
  },
  async register(f) {
    try { await createUserWithEmailAndPassword(auth, toEmail(f.user.value), f.password.value); } catch (e) { authFail(e); }
  },
  async saveProfile(f) {
    const p = S.profile;
    p.name = f.name.value.trim() || 'Diego';
    p.goalWeight = parseFloat(f.goalWeight.value) || p.goalWeight;
    p.startWeight = parseFloat(f.startWeight.value) || p.startWeight;
    p.gymTime = f.gymTime.value || p.gymTime;
    p.wake = f.wake.value || p.wake;
    p.sleep = f.sleep.value || p.sleep;
    p.waterInterval = parseInt(f.waterInterval.value, 10) || 60;
    p.phrasesOn = f.phrasesOn.checked;
    await setDoc(doc(db, 'users', S.user.uid), { profile: clone(p) }, { merge: true });
    toast('Datos guardados ✓');
    render();
  },
  async addWeight(f) {
    const kg = parseFloat(f.kg.value);
    if (!kg) return;
    const entry = { date: S.today, kg };
    await setDoc(uDoc('weights', S.today), entry);
    S.weights = S.weights.filter((w) => w.date !== S.today);
    S.weights.push(entry);
    S.weights.sort((a, b) => a.date.localeCompare(b.date));
    S.profile.weight = kg;
    await setDoc(doc(db, 'users', S.user.uid), { profile: clone(S.profile) }, { merge: true });
    toast(`Peso registrado: ${kg} kg · nueva meta de agua ${(waterTarget() / 1000).toFixed(1)} L`);
    render();
  }
};

/* ---------- Eventos ---------- */
root.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-action]');
  if (!el || !root.contains(el) || el.dataset.action === 'noop') return;
  const fn = ACTIONS[el.dataset.action];
  if (!fn) return;
  e.preventDefault();
  await fn(el);
});

root.addEventListener('submit', async (e) => {
  const f = e.target.closest('form[data-submit]');
  if (!f) return;
  e.preventDefault();
  const btn = f.querySelector('[type=submit]');
  if (btn) btn.disabled = true;
  try { await SUBMITS[f.dataset.submit](f); } finally { if (btn && btn.isConnected) btn.disabled = false; }
});

root.addEventListener('input', (e) => {
  const t = e.target;
  if (t.dataset.f) {
    const s = ensureSession();
    const st = exState(t.dataset.ex);
    st.sets[+t.dataset.i][t.dataset.f] = t.value;
    if (!s.startedAt) {
      s.dayIdx = currentDayIdx();
      s.startedAt = Date.now();
      const tb = document.getElementById('timerBlock'); if (tb) tb.innerHTML = timerBlockHTML();
      saveSession(true);
    } else {
      saveSession();
    }
    const set = st.sets[+t.dataset.i];
    if (t.dataset.f === 'reps' && String(t.value).trim() === '') set.done = false;
    const row = t.closest('.set-row');
    const ok = isSetDone(set);
    row?.classList.toggle('ok', ok);
    const chk = row?.querySelector('.set-check');
    if (chk) { chk.classList.toggle('on', ok); chk.setAttribute('aria-pressed', ok); }
    const card = t.closest('.ex');
    const done = setsDone(st.sets);
    const status = card?.querySelector('.status');
    if (status && done < st.sets.length) status.textContent = `${done}/${st.sets.length}`;
  }
  if (t.dataset.field === 'cardioMin') {
    ensureSession().cardioMin = t.value;
    saveSession();
  }
});

root.addEventListener('change', (e) => {
  const t = e.target;
  if (t.dataset.change === 'pickDay') {
    S.pickedDay = +t.value;
    if (S.session && !S.session.startedAt) { S.session.dayIdx = S.pickedDay; S.session.exercises = {}; saveSession(); }
    render();
  }
  if (t.dataset.change === 'cardioDone') {
    ensureSession().cardioDone = t.checked;
    saveSession(true);
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && S.ready) {
    if (dateKey() !== S.today) loadAll(); else { updateTimer(); updateRest(); if (S.session?.startedAt && !S.session.endedAt) keepAwake(true); }
  }
});

/* ---------- Arranque ---------- */
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch((e) => console.warn('SW', e));
}

onAuthStateChanged(auth, (user) => {
  S.user = user;
  if (user) loadAll();
  else { S.ready = false; clearInterval(S._t); render(); }
});
