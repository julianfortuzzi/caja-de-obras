// Reemplaza, en las pruebas, el lugar donde la versión de Claude guarda los datos: una base en memoria con la misma forma.
const mock = (seed) => {
  const clone = o => JSON.parse(JSON.stringify(o));
  const freeze = o => { Object.freeze(o); for (const k in o) if (o[k] && typeof o[k] === 'object') freeze(o[k]); return o; };
  const store = new Map(seed.map(s => [s.path, clone(s.data)]));
  const subs = new Map();
  const colOf = p => p.split('/').slice(0, -1).join('/');
  const snapCol = c => { const docs = [...store.entries()].filter(([p]) => colOf(p) === c).sort().map(([p, d]) => { const f = freeze(clone(d)); return { id: p.split('/').pop(), exists: true, data: () => f, metadata: { fromCache: false, hasPendingWrites: false } }; }); return { docs, size: docs.length, empty: !docs.length, docChanges: () => [], metadata: { fromCache: false, hasPendingWrites: false } }; };
  const fire = c => (subs.get(c) || []).forEach(f => f(snapCol(c)));
  const merge = (a, b) => { const o = Object.assign({}, a); for (const k in b) o[k] = (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a && a[k] && typeof a[k] === 'object') ? merge(a[k], b[k]) : b[k]; return o; };
  const lat = () => new Promise(r => setTimeout(r, window.__lat || 90));
  const busy = new Map();
  const guard = async (p, fn) => {
    if (window.__fail) { await lat(); throw { code: 'unavailable' }; }
    if (busy.get(p)) window.__overlap.push(p);
    busy.set(p, true); fn(); fire(colOf(p));
    await lat(); busy.set(p, false);
  };
  const doc = p => ({ id: p.split('/').pop(), path: p,
    set(d) { return guard(p, () => { store.set(p, clone(d)); window.__writes.push(['set', p, clone(d)]); }); },
    update(d) { if (!store.has(p)) return Promise.reject({ code: 'invalid_argument' }); return guard(p, () => { store.set(p, merge(store.get(p), clone(d))); window.__writes.push(['update', p, clone(d)]); }); },
    delete() { return guard(p, () => { store.delete(p); window.__writes.push(['delete', p]); }); },
    async get() { return { id: p.split('/').pop(), exists: store.has(p), data: () => store.get(p) }; } });
  const collection = c => ({ path: c, doc: id => doc(c + '/' + id), async get() { return snapCol(c); },
    onSnapshot(next) { const l = subs.get(c) || []; l.push(next); subs.set(c, l); setTimeout(() => next(snapCol(c)), 30); return () => subs.set(c, (subs.get(c) || []).filter(f => f !== next)); } });
  window.__writes = []; window.__overlap = []; window.__store = store; window.__clip = [];
  try { Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => { window.__clip.push(t); } }, configurable: true }); } catch (e) {}
  window.__saved = [];
  window.claude = { use: async n => n === 'db' ? { doc, collection } : n === 'downloads' ? { save: async x => { window.__saved.push(x); } } : null };
};

module.exports = { mock };
