/* Caja de obras fuera de Claude.
   Dentro de Claude, la app recibe de la plataforma dónde guardar (window.claude.use('db')).
   Acá ese lugar lo ocupa este archivo: pide correo y clave (Firebase Authentication) y guarda
   en Cloud Firestore, en usuarios/{uid}/..., con la misma forma de datos y las mismas llamadas
   que usa la app. Así index.html es el mismo en los dos lados. */
import { initializeApp } from 'firebase/app';
import {
  initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, inMemoryPersistence,
  onAuthStateChanged, signInWithEmailAndPassword, sendPasswordResetEmail, signOut, connectAuthEmulator,
} from 'firebase/auth';
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager, connectFirestoreEmulator,
  collection, doc, onSnapshot, getDocs, setDoc, updateDoc, deleteDoc, FieldPath,
} from 'firebase/firestore';

const cfg = window.CAJA_CONFIG || {};
const fb = cfg.firebase || {};
const configurada = !!(fb.apiKey && fb.projectId && fb.appId);

/* ---------- lo que la app espera encontrar ---------- */
let darDb;
const dbListo = new Promise(ok => { darDb = ok; });
const cuenta = window.CAJA_APARTE = { correo: '', salir: () => {} };

/* Bajar un archivo. En iPhone, una app instalada no siempre deja bajar: ahí se ofrece compartirlo. */
const descargas = {
  async save({ filename, data }) {
    const tipo = /\.json$/i.test(filename) ? 'application/json' : /\.csv$/i.test(filename) ? 'text/csv;charset=utf-8' : 'application/octet-stream';
    const esIos = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (esIos && navigator.canShare) {
      try {
        const archivo = new File([data], filename, { type: tipo });
        if (navigator.canShare({ files: [archivo] })) { await navigator.share({ files: [archivo], title: filename }); return; }
      } catch (e) {
        if (e && e.name === 'AbortError') { const x = new Error('cancelado'); x.code = 'declined'; throw x; }
        // si no dejó compartir (por ejemplo, pasó mucho desde el toque), se intenta bajarlo
      }
    }
    const url = URL.createObjectURL(new Blob([data], { type: tipo })), a = document.createElement('a');
    a.href = url; a.download = filename; a.rel = 'noopener'; a.style.display = 'none';
    document.body.appendChild(a); a.click();
    setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 10000);
  },
};

window.claude = { use: n => n === 'db' ? dbListo : Promise.resolve(n === 'downloads' ? descargas : null) };

/* ---------- pantalla de entrada y avisos propios de esta versión ---------- */
const estilo = document.createElement('style');
estilo.textContent =
  '.acceso{position:fixed;inset:0;z-index:100;background:var(--bg);display:flex;align-items:center;justify-content:center;padding:24px 16px;overflow:auto}' +
  '.acceso-in{width:100%;max-width:420px;display:flex;flex-direction:column;gap:14px}' +
  '.acceso .btn.pri{min-height:52px;font-size:17px}' +
  '.acceso .btn.sm{align-self:flex-start}' +
  // la pastilla va en la punta derecha del encabezado, donde la app escribe "Guardado": ahí no tapa ningún botón
  '#nube-aviso{position:fixed;top:3px;right:10px;z-index:21;box-sizing:border-box;height:30px;max-width:calc(100% - 132px);padding:0 11px;border-radius:999px;' +
    'background:var(--warn-bg);color:var(--warn);border:1px solid currentColor;font:600 12.5px/28px var(--f-body);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
  'button#nube-aviso{appearance:none;cursor:pointer;background:var(--accent);color:var(--on-accent);border-color:var(--accent)}' +
  '#nube-nota{position:fixed;left:50%;top:44px;transform:translateX(-50%);z-index:60;width:max-content;max-width:calc(100% - 32px);padding:10px 14px;border-radius:10px;' +
    'background:var(--ink);color:var(--bg);font-size:14.5px;font-weight:500;text-align:center}';
document.head.appendChild(estilo);

const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
let pantalla = null;
function mostrar(nodo) { quitar(); pantalla = nodo; document.body.appendChild(nodo); }
function quitar() { if (pantalla) { pantalla.remove(); pantalla = null; } }

function pantallaSinConfigurar() {
  mostrar(el('<div class="acceso" role="alert"><div class="acceso-in"><h1 class="t1">Caja de obras</h1>' +
    '<p>Falta conectar esta app con su base de datos. Todavía no se puede usar desde acá.</p></div></div>'));
}

const MENSAJES = {
  'auth/invalid-credential': 'El correo o la clave no coinciden.',
  'auth/wrong-password': 'El correo o la clave no coinciden.',
  'auth/user-not-found': 'El correo o la clave no coinciden.',
  'auth/invalid-email': 'Ese correo no parece válido. Revisalo.',
  'auth/missing-password': 'Poné tu clave.',
  'auth/user-disabled': 'Esa cuenta está deshabilitada.',
  'auth/too-many-requests': 'Hubo muchos intentos seguidos. Esperá unos minutos y probá de nuevo.',
  'auth/network-request-failed': 'No hay conexión. Revisá internet y probá de nuevo.',
  // estos tres son de armado, no del usuario: dicen qué falta hacer en la consola de Firebase
  'auth/operation-not-allowed': 'Falta activar el ingreso con correo y contraseña en Firebase (Authentication).',
  'auth/configuration-not-found': 'Falta activar Authentication en el proyecto de Firebase.',
  'auth/invalid-api-key': 'La app no está bien conectada con Firebase: la clave de la configuración no es válida.',
};
function mensajeAcceso(e) {
  const c = String((e && e.code) || '');
  if (MENSAJES[c]) return MENSAJES[c];
  if (c.startsWith('auth/api-key-not-valid')) return MENSAJES['auth/invalid-api-key'];
  return 'No se pudo entrar. Probá de nuevo.' + (c ? ' (' + c.slice(0, 60) + ')' : '');   // el código sirve para saber qué pasó
}

function pantallaEntrar(auth) {
  const nodo = el('<div class="acceso"><form class="acceso-in" id="a-form" novalidate>' +
    '<h1 class="t1">Caja de obras</h1><p class="nota">Entrá con tu correo y tu clave.</p>' +
    '<label class="campo"><span>Correo</span><input id="a-correo" type="email" inputmode="email" autocomplete="username" autocapitalize="none" spellcheck="false"></label>' +
    '<label class="campo"><span>Clave</span><input id="a-clave" type="password" autocomplete="current-password"></label>' +
    '<p class="err" id="a-error" role="alert" hidden></p>' +
    '<button type="submit" class="btn pri" id="a-entrar">Entrar</button>' +
    '<button type="button" class="btn sm" id="a-olvide">Olvidé mi clave</button>' +
    '<p class="nota" id="a-info" role="status" hidden></p></form></div>');
  const q = s => nodo.querySelector(s);
  const error = t => { const e = q('#a-error'); e.textContent = t || ''; e.hidden = !t; };
  const info = t => { const e = q('#a-info'); e.textContent = t || ''; e.hidden = !t; };
  let ocupado = false;
  q('#a-form').addEventListener('submit', async ev => {
    ev.preventDefault();
    if (ocupado) return;
    const correo = q('#a-correo').value.trim(), clave = q('#a-clave').value;
    info('');
    if (!correo) return error('Poné tu correo.');
    if (!clave) return error('Poné tu clave.');
    error(''); ocupado = true;
    const boton = q('#a-entrar'); boton.disabled = true; boton.textContent = 'Entrando…';
    try { await signInWithEmailAndPassword(auth, correo, clave); }   // al entrar, onAuthStateChanged saca esta pantalla
    catch (e) { error(mensajeAcceso(e)); boton.disabled = false; boton.textContent = 'Entrar'; }
    finally { ocupado = false; }
  });
  q('#a-olvide').addEventListener('click', async () => {
    const correo = q('#a-correo').value.trim();
    info('');
    if (!correo) return error('Poné tu correo arriba y tocá de nuevo "Olvidé mi clave".');
    error('');
    try {
      await sendPasswordResetEmail(auth, correo);
      info('Si ese correo tiene cuenta, te va a llegar un mensaje para cambiar la clave. Mirá también en correo no deseado.');
    } catch (e) { error(e && e.code === 'auth/invalid-email' ? MENSAJES['auth/invalid-email'] : e && e.code === 'auth/network-request-failed' ? MENSAJES['auth/network-request-failed'] : 'No se pudo mandar el correo. Probá de nuevo.'); }
  });
  mostrar(nodo);
  setTimeout(() => { try { q('#a-correo').focus({ preventScroll: true }); } catch (_) {} }, 0);
}

/* Avisos de esta versión. Una pastilla fija mientras haya cambios que todavía no llegaron a la nube
   ("Sin conexión") o una versión nueva para cargar; y una nota que se va sola cuando hay algo que explicar. */
const ESPERA = 4000;
const nube = { pend: 0, desde: 0, colgadas: 0, version: false };
let avisoT = null, notaT = null, sinSenalAntes = false, explicado = 0;
function nota(texto, ms) {
  let n = document.getElementById('nube-nota');
  if (!n) { n = document.createElement('div'); n.id = 'nube-nota'; n.setAttribute('role', 'status'); document.body.appendChild(n); }
  n.textContent = texto;
  clearTimeout(notaT); notaT = setTimeout(() => n.remove(), ms || 6000);
}
function pintarAviso() {
  clearTimeout(avisoT);
  const demora = nube.pend > 0 ? Date.now() - nube.desde : 0;
  const sinSenal = nube.pend > 0 && (demora >= ESPERA || nube.colgadas > 0 || navigator.onLine === false);
  let p = document.getElementById('nube-aviso');
  if (!sinSenal && !nube.version) { if (p) p.remove(); }
  else {
    const boton = !sinSenal, texto = sinSenal ? 'Sin conexión' : 'Versión nueva · Actualizar';
    if (p && (p.tagName === 'BUTTON') !== boton) { p.remove(); p = null; }
    if (!p) {
      p = document.createElement(boton ? 'button' : 'div'); p.id = 'nube-aviso';
      if (boton) { p.type = 'button'; p.addEventListener('click', () => location.reload()); }
      else p.setAttribute('role', 'status');
      document.body.appendChild(p);
    }
    if (p.textContent !== texto) p.textContent = texto;
  }
  if (sinSenal && !sinSenalAntes && Date.now() - explicado > 60000) {
    explicado = Date.now();
    nota('Sin conexión. Lo que cargues queda guardado en el teléfono y se sube solo cuando vuelva la señal.', 7000);
  }
  sinSenalAntes = sinSenal;
  if (nube.pend > 0 && demora < ESPERA) avisoT = setTimeout(pintarAviso, ESPERA - demora + 50);
}
window.addEventListener('online', pintarAviso);
window.addEventListener('offline', pintarAviso);

/* ---------- Firestore con la forma que usa la app ---------- */
const CODIGOS = { 'resource-exhausted': 'quota_exceeded', 'permission-denied': 'not_granted', 'unauthenticated': 'revoked', 'invalid-argument': 'invalid_argument', 'not-found': 'not_found' };
function traducir(e) {
  const x = new Error((e && e.message) || 'error');
  x.code = CODIGOS[e && e.code] || (e && e.code) || 'error';
  return x;
}
/* Si la base rechaza la lectura es que algo del armado en Firebase quedó sin hacer: se dice qué. */
const AYUDA = {
  'permission-denied': 'La base de datos no dio permiso para leer tus datos. Revisá que las reglas de Firestore estén publicadas.',
  'not-found': 'No se encontró la base de datos. Revisá que Firestore esté creado en el proyecto de Firebase.',
};
const ayudado = new Set();
function ayudar(e) {
  const c = e && e.code;
  if (!AYUDA[c] || ayudado.has(c)) return;
  ayudado.add(c); nota(AYUDA[c], 20000);
}

/* Una escritura queda guardada en el teléfono al instante y Firestore la sube cuando puede.
   Si el servidor contesta enseguida, se espera esa respuesta (y un rechazo llega como error).
   Si a los 4 segundos no contestó (sin señal), se sigue: el cambio ya está guardado acá y se
   sube solo al volver la conexión, aunque se cierre la app. */
function alServidor(promesa) {
  if (!nube.pend) nube.desde = Date.now();
  nube.pend++; pintarAviso();
  const fin = promesa.then(() => null, e => traducir(e));   // nunca rechaza: da null o el error
  fin.then(() => { nube.pend--; pintarAviso(); });
  // si ya se sabe que no hay señal, no tiene sentido esperar los 4 segundos cada vez
  const sinSenal = navigator.onLine === false || nube.colgadas > 0;
  return new Promise((ok, ko) => {
    let resuelta = false;
    const t = setTimeout(() => {
      if (resuelta) return;
      resuelta = true; ok();
      nube.colgadas++;
      fin.then(e => {
        nube.colgadas--;
        if (e) nota('Un cambio no se pudo guardar en la nube. Revisá que esté todo como lo dejaste.', 12000);
      });
    }, sinSenal ? 300 : ESPERA);
    fin.then(e => { if (resuelta) return; resuelta = true; clearTimeout(t); if (e) ko(e); else ok(); });
  });
}

/* update() de la app mezcla por dentro ({tot: {cobrado: 5}} cambia solo tot.cobrado) y falla si el
   documento no existe. En Firestore eso es updateDoc con el camino de cada campo. */
const esMapa = v => !!v && typeof v === 'object' && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype;
function aplanar(o, pre, out) {
  for (const k of Object.keys(o)) {
    if (k === '') continue;
    const v = o[k], camino = pre.concat(k);
    if (esMapa(v)) aplanar(v, camino, out);          // un mapa vacío no cambia nada
    else if (v !== undefined) out.push(new FieldPath(...camino), v);
  }
  return out;
}

function adaptador(fs, uid) {
  const base = 'usuarios/' + uid + '/';
  return {
    collection: p => ({
      onSnapshot: (alLlegar, alFallar) => onSnapshot(collection(fs, base + p), { includeMetadataChanges: true }, alLlegar, e => { ayudar(e); if (alFallar) alFallar(traducir(e)); }),
      get: () => getDocs(collection(fs, base + p)).catch(e => { throw traducir(e); }),
    }),
    doc: p => ({
      set: datos => alServidor(setDoc(doc(fs, base + p), datos)),
      update: parche => { const pares = aplanar(parche, [], []); return pares.length ? alServidor(updateDoc(doc(fs, base + p), ...pares)) : Promise.resolve(); },
      delete: () => alServidor(deleteDoc(doc(fs, base + p))),
    }),
  };
}

/* ---------- arranque ---------- */
function arrancar() {
  if (!configurada) { pantallaSinConfigurar(); return; }
  const app = initializeApp(fb);
  const auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence, inMemoryPersistence] });
  auth.languageCode = 'es';   // el correo para cambiar la clave llega en castellano
  let fs;
  try { fs = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }), ignoreUndefinedProperties: true }); }
  catch (_) { fs = initializeFirestore(app, { ignoreUndefinedProperties: true }); }
  const emu = cfg.emuladores;
  if (emu) {   // solo en las pruebas
    connectAuthEmulator(auth, emu.auth, { disableWarnings: true });
    connectFirestoreEmulator(fs, emu.firestore[0], emu.firestore[1]);
  }
  cuenta.salir = () => { signOut(auth).catch(() => {}).then(() => location.reload()); };
  let dentro = false;
  onAuthStateChanged(auth, usuario => {
    if (usuario) {
      if (dentro) return;
      dentro = true;
      cuenta.correo = usuario.email || '';
      quitar();
      darDb(adaptador(fs, usuario.uid));
    } else if (dentro) location.reload();   // se cerró la sesión: se vuelve a pedir la entrada
    else pantallaEntrar(auth);
  });
}

try { arrancar(); }
catch (e) { console.error(e); pantallaSinConfigurar(); }

/* ---------- instalada en el teléfono: archivos guardados y versiones nuevas ---------- */
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  const sw = navigator.serviceWorker;
  const miVersion = (document.querySelector('meta[name="caja:version"]') || {}).content || '';
  window.addEventListener('load', () => {
    sw.register('./sw.js').then(reg => {
      // al volver a la app se mira si hay una versión nueva
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
    }).catch(() => {});
  });
  // Si se instala una versión nueva con la app abierta, lo que se ve quedó viejo: se ofrece actualizar.
  sw.addEventListener('controllerchange', () => {
    const nuevo = sw.controller;
    const mirar = () => fetch('./', { cache: 'no-store' }).then(r => r.text()).then(html => {
      const m = /<meta name="caja:version" content="([^"]*)">/.exec(html);
      if (m && miVersion && m[1] !== miVersion) { nube.version = true; pintarAviso(); }
    }).catch(() => {});
    // se espera a que la versión nueva termine de quedar a cargo: recién ahí contesta con su propia página
    if (!nuevo || nuevo.state === 'activated') mirar();
    else nuevo.addEventListener('statechange', () => { if (nuevo.state === 'activated') mirar(); });
  });
}
