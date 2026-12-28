/* Deja la app instalada en el teléfono: guarda sus archivos para que abra rápido y también sin señal.
   La página principal se busca primero en internet, así las actualizaciones llegan solas;
   si no hay conexión (o tarda mucho) se usa la copia guardada. Los datos no pasan por acá:
   van directo a Firebase. */
const VERSION = "1b5bdb22db";
const CACHE = 'caja-' + VERSION;
const ARCHIVOS = ["./","manifest.webmanifest?v=3d41a44c89","config.js?v=831a9d5ff7","nube.js?v=6e291db3fe","fuentes/fuentes.css?v=67b6b4b41f","fuentes/barlow-400.woff2","fuentes/barlow-500.woff2","fuentes/barlow-600.woff2","fuentes/barlow-700.woff2","fuentes/big-shoulders-display.woff2","iconos/apple-touch-icon.png","iconos/icono-192.png","iconos/icono-512.png","iconos/icono-maskable-512.png"];
const RAIZ = self.registration.scope;                 // la carpeta de la app; termina en "/"
const CAMINO = new URL(RAIZ).pathname;
const ESPERA = 4000;

self.addEventListener('install', e => {
  // cache: 'reload' los baja del servidor y no de la memoria del navegador, para que todos sean de esta versión
  e.waitUntil(caches.open(CACHE)
    .then(c => c.addAll(ARCHIVOS.map(u => new Request(u, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k.startsWith('caja-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Siempre se busca en lo guardado por ESTA versión: al cambiar de versión conviven un momento dos copias.
const enCache = pedido => caches.open(CACHE).then(c => c.match(pedido));
const guardada = () => enCache(RAIZ);

/* La página: primero la de internet (y se guarda para la próxima); si falla o tarda, la guardada. */
function pagina(url) {
  let guardando = Promise.resolve();
  const deRed = fetch(url, { cache: 'no-cache', credentials: 'same-origin', redirect: 'manual' }).then(r => {
    if (r.ok) {
      const copia = r.clone();
      guardando = caches.open(CACHE).then(c => c.put(RAIZ, copia)).catch(() => {});
      return r;
    }
    if (r.type === 'opaqueredirect') return r;        // el navegador sigue la redirección
    return guardada().then(g => g || r);              // el servidor contestó mal: mejor la copia guardada
  }, () => guardada());
  const tarde = new Promise(ok => setTimeout(ok, ESPERA)).then(guardada);
  return {
    respuesta: Promise.race([deRed, tarde]).then(r => r || deRed).then(r => r || Response.error()),
    trabajo: deRed.then(() => guardando, () => {}),
  };
}

/* Lo demás (tipografías, íconos, el programa): lo guardado y, si no está, internet. */
function recurso(pedido) {
  let guardando = Promise.resolve();
  const respuesta = enCache(pedido).then(r => r || fetch(pedido).then(resp => {
    if (resp.ok) { const copia = resp.clone(); guardando = caches.open(CACHE).then(c => c.put(pedido, copia)).catch(() => {}); }
    return resp;
  }));
  return { respuesta, trabajo: respuesta.then(() => guardando, () => {}) };
}

self.addEventListener('fetch', e => {
  const pedido = e.request;
  if (pedido.method !== 'GET') return;
  const url = new URL(pedido.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(CAMINO)) return;
  let r;
  if (pedido.mode === 'navigate') {
    if (url.pathname !== CAMINO && url.pathname !== CAMINO + 'index.html') return;   // otra cosa abierta a mano: sin tocar
    r = pagina(url.href);
  } else r = recurso(pedido);
  e.respondWith(r.respuesta);
  e.waitUntil(r.trabajo);
});
