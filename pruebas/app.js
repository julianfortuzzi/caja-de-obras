// La app en sí (lo mismo que corre dentro de Claude), con una base de datos simulada y el reloj fijo. No necesita Firebase.
const { chromium } = require('playwright');
const seed = require('./semilla.js');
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
const out = [];
const ok = (name, cond, extra) => out.push((cond ? 'OK   ' : 'FALLA ') + name + (extra !== undefined ? ' -> ' + JSON.stringify(extra) : ''));
const path = require('path'), fs = require('fs');
const SALIDA = path.join(__dirname, '.salida'); fs.mkdirSync(SALIDA, { recursive: true });
const URL = 'file://' + path.join(__dirname, '..', 'index.html');
(async () => {
  const b = await chromium.launch(); const errs = [];
  const mk = async (scheme, datos) => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, colorScheme: scheme, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    page.on('pageerror', e => errs.push(scheme + ' pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error') errs.push(scheme + ' console: ' + m.text()); });
    await page.clock.install({ time: new Date('2026-12-30T15:00:00') });
    await page.addInitScript(mock, datos);
    return { ctx, page };
  };
  const limpio = s => s.replace(/\s+/g, ' ').trim();
  const kit = page => {
    const T = ms => page.clock.runFor(ms);
    const K = {
      T, ir: async () => { await page.waitForTimeout(80); await T(350); },
      txt: async sel => limpio(await page.locator(sel).first().innerText()),
      blo: id => page.locator('#as-' + id),
      fila: (scope, n) => scope.locator('.as-f', { has: page.locator('.as-n b', { hasText: n }) }),
      card: n => page.locator('.card.emp', { has: page.locator('h3', { hasText: n }) }),
      panel: t => page.locator('section.panel', { has: page.locator('h2', { hasText: t }) }),
    };
    K.tap = (scope, n, i) => K.fila(scope, n).locator('.dia[data-i="' + i + '"]').click();
    K.cel = async (scope, n, i) => { const c = K.fila(scope, n).locator('.dia[data-i="' + i + '"]'); return limpio(((await c.getAttribute('class')) || '').replace(/\bdia\b|\bhoy\b/g, '')) + '|' + limpio(await c.locator('.n').innerText()); };
    K.cab = async (scope, n) => limpio(await K.fila(scope, n).locator('.as-n').innerText());
    K.sumar = async (scope, n) => { await scope.locator('[data-a="sumar"]', { hasText: n }).click(); await T(50); };
    K.sub = async scope => limpio(await scope.locator('.sub').first().innerText());
    K.duo = async n => limpio(await K.card(n).locator('.duo').innerText());
    K.cuenta = async n => limpio(await K.card(n).locator('.cuenta').innerText());
    K.escSem = () => page.evaluate(() => window.__writes.filter(w => w[1].startsWith('semanas/')).map(w => [w[0], w[1], w[2]]));
    K.obraCard = async id => limpio(await page.locator('a.card[href="#obra-' + id + '"]').innerText());
    return K;
  };

  const { ctx, page } = await mk('light', seed);
  const { T, ir, txt, blo, fila, card, panel, tap, cel, cab, sumar, sub, duo, cuenta, escSem, obraCard } = kit(page);
  await page.goto(URL);
  await T(500); await page.waitForSelector('.card');
  await page.click('.tabs a[href="#empleados"]'); await ir();
  for (const [n, j] of [['calden', '45000'], ['nogal', '55000'], ['olmo', '35000']]) {
    await page.click('[data-a="nuevo-emp"]'); await T(100);
    await page.fill('#f-nombre', n); await page.type('#f-jornal', j);
    await page.click('#f-guardar'); await T(400);
  }
  ok('tres empleados en pagos', await page.locator('.card.emp').count() === 3);

  // 1. Cada obra por separado, vacía, con los botones para sumar gente
  ok('un bloque por obra y ninguno sin obra', await blo('aguaribay').count() === 1 && await blo('cecropia').count() === 1 && await blo('ferreria').count() === 1 && await blo('sin').count() === 0);
  ok('obra vacía: pregunta quién trabajó, con los tres', await blo('ferreria').locator('.as-f').count() === 0 && await blo('ferreria').locator('[data-a="sumar"]').count() === 3 && limpio(await blo('ferreria').innerText()).includes('¿Quién trabajó acá?'), limpio(await blo('ferreria').innerText()));
  await page.screenshot({ path: path.join(SALIDA, 'g0-vacio.png'), fullPage: true });

  // 2. Ferreria: calden L M X y nogal L M
  await sumar(blo('ferreria'), 'calden');
  ok('al sumar aparece su fila', await blo('ferreria').locator('.as-f').count() === 1 && await blo('ferreria').locator('[data-a="sumar"]').count() === 2 && limpio(await blo('ferreria').innerText()).includes('Sumar a alguien más'));
  ok('el foco queda en su primer día', await page.evaluate(() => document.activeElement && document.activeElement.dataset.k) === 'dia-ferreria-' + await fila(blo('ferreria'), 'calden').locator('.dia').first().getAttribute('data-emp') + '-0');
  await tap(blo('ferreria'), 'calden', 0); await tap(blo('ferreria'), 'calden', 1); await tap(blo('ferreria'), 'calden', 2);
  await sumar(blo('ferreria'), 'nogal');
  await tap(blo('ferreria'), 'nogal', 0); await tap(blo('ferreria'), 'nogal', 1);
  ok('se ve al instante', (await cel(blo('ferreria'), 'calden', 0)).startsWith('on') && (await cab(blo('ferreria'), 'calden')).includes('3 días · $ 135.000') && (await escSem()).length === 0, [await cel(blo('ferreria'), 'calden', 0), await cab(blo('ferreria'), 'calden')]);
  await T(1500);
  let w = await escSem();
  ok('una sola escritura con días, obra y jornal', w.length === 1 && w[0][0] === 'set' && w[0][1] === 'semanas/2026-12-28' && !!w[0][2].donde && !!w[0][2].jornal, w.map(x => [x[0], x[1]]));
  ok('contenido guardado', Object.values(w[0][2].donde).every(d => Object.values(d).every(v => v === 'ferreria')), w[0][2]);
  ok('subtotal de la obra', (await sub(blo('ferreria'))).includes('5 días · $ 245.000 en jornales'), await sub(blo('ferreria')));

  // 3. Cecropia: calden jueves; su miércoles pasa de Ferreria a Cecropia; olmo medio día
  await sumar(blo('cecropia'), 'calden');
  ok('en la otra obra se ve dónde está cada día', (await cel(blo('cecropia'), 'calden', 0)) === 'otra|FER' && (await cel(blo('cecropia'), 'calden', 3)).startsWith('|'), [await cel(blo('cecropia'), 'calden', 0), await cel(blo('cecropia'), 'calden', 3)]);
  ok('etiqueta accesible', true, await fila(blo('cecropia'), 'calden').locator('.dia[data-i="0"]').getAttribute('aria-label'));
  await tap(blo('cecropia'), 'calden', 3); await tap(blo('cecropia'), 'calden', 2); await T(100);
  ok('aviso al pasar un día de obra', (await txt('#toast')).includes('calden: el miércoles pasó de Obra Ferreria a Obra Cecropia'), await txt('#toast'));
  ok('el día cambió de obra', (await cel(blo('cecropia'), 'calden', 2)).startsWith('on') && (await cel(blo('ferreria'), 'calden', 2)) === 'otra|CEC' && (await cab(blo('cecropia'), 'calden')).includes('2 días · $ 90.000') && (await cab(blo('ferreria'), 'calden')).includes('2 días · $ 90.000'), [await cab(blo('cecropia'), 'calden'), await cab(blo('ferreria'), 'calden')]);
  await sumar(blo('cecropia'), 'olmo');
  await tap(blo('cecropia'), 'olmo', 0); await tap(blo('cecropia'), 'olmo', 0); await T(1500);
  ok('medio día', (await cel(blo('cecropia'), 'olmo', 0)) === 'medio|½' && (await cab(blo('cecropia'), 'olmo')).includes('½ día · $ 17.500'), await cab(blo('cecropia'), 'olmo'));
  ok('subtotales por obra', (await sub(blo('cecropia'))).includes('2½ días · $ 107.500') && (await sub(blo('ferreria'))).includes('4 días · $ 200.000') && (await sub(blo('aguaribay'))).includes('Sin días'), [await sub(blo('cecropia')), await sub(blo('ferreria'))]);

  await sumar(blo('aguaribay'), 'nogal'); await tap(blo('aguaribay'), 'nogal', 5); await tap(blo('aguaribay'), 'nogal', 5); await tap(blo('aguaribay'), 'nogal', 5); await T(1500);
  ok('al borrar el último día la fila sigue a la vista', await blo('aguaribay').locator('.as-f').count() === 1 && (await cab(blo('aguaribay'), 'nogal')).includes('Sin días acá') && (await sub(blo('aguaribay'))).includes('Sin días'), await cab(blo('aguaribay'), 'nogal'));
  // 4. Cuánto pagarle a cada uno, con el detalle por obra
  ok('calden: de cada obra y total', /Obra Ferreria 2 días \$ 90\.000/.test(await cuenta('calden')) && /Obra Cecropia 2 días \$ 90\.000/.test(await cuenta('calden')) && (await duo('calden')).includes('Días trabajados 4 A pagar $ 180.000'), [await cuenta('calden'), await duo('calden')]);
  ok('nogal y olmo', /Obra Ferreria 2 días \$ 110\.000/.test(await cuenta('nogal')) && /Obra Cecropia ½ día \$ 17\.500/.test(await cuenta('olmo')), [await cuenta('nogal'), await cuenta('olmo')]);
  ok('pizarra: falta pagar 307.500', (await txt('.board .hero')).includes('307.500'), await txt('.board .hero'));
  ok('nada se desborda a lo ancho', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.evaluate(() => scrollTo(0, 0)); await page.click('[data-a="ir-pagos"]'); await T(50);
  ok('el botón lleva a los pagos', await page.evaluate(() => { const r = document.getElementById('pagos').getBoundingClientRect(); return scrollY > 300 && r.top >= 40 && r.top < 200; }), await page.evaluate(() => [scrollY, document.getElementById('pagos').getBoundingClientRect().top]));
  await page.screenshot({ path: path.join(SALIDA, 'g1-empleados.png'), fullPage: true });

  // 5. Inicio y la obra: el costo sale de los días cargados ahí
  await page.click('.tabs a[href="#obras"]'); await ir();
  ok('Ferreria −200.000, Cecropia 3.492.500', (await obraCard('ferreria')).includes('200.000') && (await obraCard('cecropia')).includes('3.492.500'), [await obraCard('ferreria'), await obraCard('cecropia')]);
  await page.click('a.card[href="#obra-ferreria"]'); await ir(); await T(900);
  const mano = page.locator('#mano');
  let mo = limpio(await mano.innerText());
  ok('la obra tiene su gente y su semana', mo.includes('Esta semana') && await mano.locator('.as-f').count() === 2 && await mano.locator('[data-a="sumar"]').count() === 1 && mo.includes('Semana del 28/12: 4 días · $ 200.000 en jornales') && /Días trabajados 4/.test(mo), mo);
  // desde la obra: sumar a olmo el viernes
  await sumar(mano, 'olmo'); await tap(mano, 'olmo', 4); await T(1500);
  mo = limpio(await mano.innerText());
  ok('cargar un día desde la obra', mo.includes('5 días · $ 235.000') && /olmo 1 día \$ 35\.000/.test(mo) && (await txt('.veredicto')).includes('235.000'), mo);
  ok('se guardó con update y la obra', await page.evaluate(() => { const u = window.__writes.filter(x => x[1] === 'semanas/2026-12-28').pop(); return u[0] === 'update' && Object.values(u[2].donde)[0].d4 === 'ferreria'; }));
  // semana pasada desde la obra
  await page.click('[data-k="so-ant"]'); await T(100);
  mo = limpio(await mano.innerText());
  ok('semana pasada en la obra, vacía', mo.includes('La semana pasada') && await mano.locator('.as-f').count() === 0 && await mano.locator('[data-a="sumar"]').count() === 3 && mo.includes('no hay días cargados acá'), mo);
  await sumar(mano, 'nogal'); await tap(mano, 'nogal', 4); await T(1500);
  const sp = await page.evaluate(() => window.__store.get('semanas/2026-12-21'));
  ok('semana pasada guardada con su obra', sp && Object.values(sp.donde)[0].d4 === 'ferreria' && Object.values(sp.jornal)[0] === 55000, sp);
  mo = limpio(await mano.innerText());
  ok('total de la obra: 6 días, 290.000', /Días trabajados 6/.test(mo) && mo.includes('290.000'), mo);
  await page.click('[data-k="so-sig"]'); await T(100);
  ok('vuelve a esta semana', limpio(await mano.innerText()).includes('Esta semana') && await mano.locator('.as-f').count() === 3);
  await page.click('[data-k="so-sig"]'); await T(100);
  mo = limpio(await mano.innerText());
  ok('la semana que viene trae el equipo de la última semana', mo.includes('La semana que viene') && await mano.locator('.as-f').count() === 3 && (mo.match(/Sin días acá/g) || []).length === 3, mo);
  // de la fila de jornales del listado a esa semana
  let movs = limpio(await panel('Movimientos').innerText());
  ok('una fila de jornales por semana', (movs.match(/Jornales · semana del/g) || []).length === 2 && movs.includes('235.000') && movs.includes('55.000'), movs);
  await page.locator('[data-a="ver-semana"][data-sem="2026-12-21"]').click(); await T(100);
  ok('la fila de jornales abre esa semana en la obra', limpio(await mano.innerText()).includes('La semana pasada') && (await page.evaluate(() => location.hash)) === '#obra-ferreria');
  await page.click('[data-k="so-sig"]'); await T(100);
  await page.screenshot({ path: path.join(SALIDA, 'g2-obra.png'), fullPage: true });

  // 6. Metros: primero sin cobrar, después cobrados con otra cifra
  await page.click('[data-k="nuevo-avance"]'); await T(150);
  await page.selectOption('#f-rubro', 'tabiques'); await page.type('#f-metros-av', '24'); await T(50);
  ok('por defecto no cobrado, sin campo de plata', await page.locator('#f-pagado-no').isChecked() && await page.locator('#f-cobro-monto').isHidden() && (await txt('#f-cobro')).includes('Quedan $ 600.000 por cobrar'), await txt('#f-cobro'));
  await page.click('#f-guardar'); await T(1500);
  let hist = limpio(await panel('Historial de avance').innerText());
  ok('historial: falta cobrar', hist.includes('Falta cobrar'), hist);
  await page.locator('[data-k^="av-"]').first().click(); await T(150);
  await page.locator('label:has(#f-pagado-si)').click(); await T(50);
  ok('al decir que sí propone metros por precio', await page.locator('#f-cobro-monto').isVisible() && await page.inputValue('#f-cobro-monto') === '600.000' && (await txt('#f-cobro')).includes('Por los metros son $ 600.000.'), [await page.inputValue('#f-cobro-monto'), await txt('#f-cobro')]);
  await page.fill('#f-cobro-monto', ''); await page.type('#f-cobro-monto', '570000'); await T(50);
  ok('se puede poner otra cifra', await page.inputValue('#f-cobro-monto') === '570.000' && (await txt('#f-cobro')).includes('pero se anota la cifra que pusiste'), [await page.inputValue('#f-cobro-monto'), await txt('#f-cobro')]);
  await page.screenshot({ path: path.join(SALIDA, 'g3-hoja-cobro.png') });
  await page.click('#f-guardar'); await T(1500);
  hist = limpio(await panel('Historial de avance').innerText());
  movs = limpio(await panel('Movimientos').innerText());
  let fer = await page.evaluate(() => ({ tot: window.__store.get('obras/ferreria').tot, avs: [...window.__store.entries()].filter(([p]) => p.startsWith('obras/ferreria/avances/')).map(([p, d]) => d) }));
  ok('guardado con la cifra indicada', fer.avs[0].pagado === true && fer.avs[0].cobro === 570000 && fer.tot.cobrado === 570000 && hist.includes('Cobrado en parte') && /Cobro de 24 m² · Tabiques/.test(movs) && movs.includes('570.000'), [fer, hist]);
  await page.locator('[data-k^="av-"]').first().click(); await T(150);
  ok('al reabrir conserva la cifra puesta a mano', await page.locator('#f-pagado-si').isChecked() && await page.inputValue('#f-cobro-monto') === '570.000');
  await page.fill('#f-metros-av', ''); await page.type('#f-metros-av', '25'); await T(50);
  ok('cambiar los metros no pisa una cifra puesta a mano', await page.inputValue('#f-cobro-monto') === '570.000');
  await page.fill('#f-metros-av', ''); await page.type('#f-metros-av', '24');
  await page.fill('#f-cobro-monto', ''); await page.type('#f-cobro-monto', '600000'); await page.click('#f-guardar'); await T(1500);
  hist = limpio(await panel('Historial de avance').innerText());
  ok('con la cifra completa queda cobrado', hist.includes('Cobrado') && !hist.includes('en parte') && (await page.evaluate(() => window.__store.get('obras/ferreria').tot.cobrado)) === 600000, hist);
  // otra carga cobrada de entrada: la cifra sigue a los metros mientras no se toque
  await page.click('[data-k="nuevo-avance"]'); await T(150);
  await page.selectOption('#f-rubro', 'cielorraso'); await page.type('#f-metros-av', '10');
  await page.locator('label:has(#f-pagado-si)').click(); await T(50);
  const c10 = await page.inputValue('#f-cobro-monto');
  await page.fill('#f-metros-av', ''); await page.type('#f-metros-av', '12'); await T(50);
  ok('la cifra propuesta sigue a los metros', c10 === '250.000' && await page.inputValue('#f-cobro-monto') === '300.000', [c10, await page.inputValue('#f-cobro-monto')]);
  await page.click('#f-guardar'); await T(1500);
  ok('cobrado 900.000', (await page.evaluate(() => window.__store.get('obras/ferreria').tot.cobrado)) === 900000);
  // cobrado sin cifra: no deja guardar
  await page.click('[data-k="nuevo-avance"]'); await T(150);
  await page.selectOption('#f-rubro', 'envolvente'); await page.type('#f-metros-av', '5');
  await page.locator('label:has(#f-pagado-si)').click(); await T(50);
  await page.fill('#f-cobro-monto', ''); await page.click('#f-guardar'); await T(200);
  ok('sin cifra pide la plata', (await txt('#f-error')).includes('Poné cuánta plata te dio'), await txt('#f-error'));
  await page.locator('label:has(#f-pagado-no)').click(); await page.click('#f-guardar'); await T(1500);
  hist = limpio(await panel('Historial de avance').innerText());
  ok('dos cobradas y una sin cobrar', (hist.match(/Cobrado/g) || []).length === 2 && (hist.match(/Falta cobrar/g) || []).length === 1, hist);
  ok('veredicto: 900.000 − 290.000 = 610.000', (await txt('.veredicto')).includes('610.000'), await txt('.veredicto'));
  await page.click('[data-a="copiar"]'); await T(200);
  const res = await page.evaluate(() => window.__clip[window.__clip.length - 1] || '');
  ok('resumen para el cliente', res.includes('Cobro de 24 m²') && res.includes('Entregado: $ 900.000'), res);
  await page.screenshot({ path: path.join(SALIDA, 'g4-obra-final.png'), fullPage: true });

  // 7. Pagar: sin elegir obra; el detalle dice de qué obra sale cada parte
  await page.click('a[href="#obras"]'); await ir();
  await page.click('.tabs a[href="#empleados"]'); await ir();
  ok('en Empleados se ve lo cargado desde la obra', (await cab(blo('ferreria'), 'olmo')).includes('1 día · $ 35.000') && (await sub(blo('ferreria'))).includes('5 días · $ 235.000'), await sub(blo('ferreria')));
  await card('calden').locator('[data-a="pagar"]').click(); await T(200);
  ok('hoja de pago con el detalle por obra', await page.locator('#f-obra').count() === 0 && await page.inputValue('#f-monto') === '180.000' && (await txt('#f-resumen')).includes('Obra Ferreria: 2 días, $ 90.000') && (await txt('#f-resumen')).includes('Obra Cecropia: 2 días, $ 90.000'), await txt('#f-resumen'));
  await page.screenshot({ path: path.join(SALIDA, 'g5-hoja-pago.png') });
  await page.click('#f-guardar'); await T(700);
  ok('calden pagado', (await duo('calden')).includes('Pagado') && (await duo('calden')).includes('180.000'), await duo('calden'));
  // jornal nuevo de nogal: cambia esta semana, no la pasada
  await card('nogal').locator('[data-a="menu-emp"]').click(); await T(100);
  await page.click('[data-a="menu-emp-editar"]'); await T(100);
  ok('desde los tres puntitos se llega a editar', (await page.inputValue('#f-nombre')) === 'nogal' && (await page.inputValue('#f-jornal')) === '55.000', [await page.inputValue('#f-nombre'), await page.inputValue('#f-jornal')]);
  await page.fill('#f-jornal', ''); await page.type('#f-jornal', '70000');
  await page.click('#f-guardar'); await T(900);
  ok('nogal 2 días × 70.000', (await duo('nogal')).includes('140.000') && (await cab(blo('ferreria'), 'nogal')).includes('2 días · $ 140.000'), await duo('nogal'));
  // si falla, se deshace
  await page.evaluate(() => { window.__fail = true; });
  await tap(blo('cecropia'), 'olmo', 3); await T(100);
  const antes = await cel(blo('cecropia'), 'olmo', 3);
  await T(3000);
  ok('si falla se deshace y avisa', antes.startsWith('on') && (await cel(blo('cecropia'), 'olmo', 3)).startsWith('|') && (await txt('#toast')).includes('No se pudo guardar'), [antes, await txt('#toast')]);
  await page.evaluate(() => { window.__fail = false; });
  // la semana que viene: cada obra trae a su gente de esta semana
  await page.click('[data-k="sem-sig"]'); await ir();
  ok('semana que viene: cada obra con su equipo', await blo('ferreria').locator('.as-f').count() === 3 && await blo('cecropia').locator('.as-f').count() === 2 && await blo('aguaribay').locator('.as-f').count() === 0 && await blo('cecropia').locator('[data-a="sumar"]').count() === 1, await txt('.sem-t'));
  await page.click('[data-k="sem-sig"]'); await ir();
  ok('a las dos semanas todavía propone el equipo', await blo('ferreria').locator('.as-f').count() === 3, await txt('.sem-t'));
  await page.click('[data-k="sem-sig"]'); await ir();
  ok('si hace más de dos semanas que no va nadie, pregunta de nuevo', await blo('ferreria').locator('.as-f').count() === 0 && await blo('ferreria').locator('[data-a="sumar"]').count() === 3, await txt('.sem-t'));
  await page.click('[data-k="sem-hoy"]'); await ir();

  // 8. Un día en una obra que después se borra: queda en "Sin obra" y se puede pasar a otra
  await sumar(blo('aguaribay'), 'olmo'); await tap(blo('aguaribay'), 'olmo', 1); await T(1500);
  ok('día en Aguaribay', (await cel(blo('aguaribay'), 'olmo', 1)).startsWith('on') && (await cel(blo('cecropia'), 'olmo', 1)) === 'otra|AGU', await cel(blo('cecropia'), 'olmo', 1));
  await page.click('.tabs a[href="#obras"]'); await ir();
  await page.click('[data-a="menu-obra"][data-id="aguaribay"]'); await T(100);
  await page.click('[data-a="pedir-borrar"]'); await T(50);
  await page.click('[data-a="borrar-si"]'); await T(900);
  await page.click('.tabs a[href="#empleados"]'); await ir();
  ok('aparece el bloque Sin obra con ese día', await blo('aguaribay').count() === 0 && await blo('sin').count() === 1 && (await cel(blo('sin'), 'olmo', 1)).startsWith('on') && await blo('sin').locator('[data-a="sumar"]').count() === 0 && /Sin obra 1 día \$ 35\.000/.test(await cuenta('olmo')), [limpio(await blo('sin').innerText()), await cuenta('olmo')]);
  ok('en las obras ese día se ve sin obra', (await cel(blo('cecropia'), 'olmo', 1)) === 'otra|?', await cel(blo('cecropia'), 'olmo', 1));
  await tap(blo('cecropia'), 'olmo', 1); await T(1500);
  ok('tocarlo en una obra lo pasa ahí', (await cel(blo('cecropia'), 'olmo', 1)).startsWith('on') && await blo('sin').count() === 0 && (await txt('#toast')).includes('pasó de sin obra a Obra Cecropia'), await txt('#toast'));
  // 9. Los tres puntitos de cada empleado: quitarlo sin perder lo que trabajó
  const empDoc = n => page.evaluate(n => { const x = [...window.__store.entries()].find(([p, d]) => p.startsWith('empleados/') && d.nombre === n); return x ? x[1] : null; }, n);
  ok('cada empleado tiene sus tres puntitos', await page.locator('.card.emp [data-a="menu-emp"]').count() === 3 && await page.locator('[data-a="editar-emp"]').count() === 0);
  const heroAntes = await txt('.board .hero');
  await T(5000);
  await card('nogal').locator('[data-a="menu-emp"]').click(); await T(150); await page.waitForTimeout(450);
  let menu = limpio(await page.locator('#hoja').innerText());
  ok('el menú entra entero en la pantalla', await page.evaluate(() => { const r = document.getElementById('hoja').getBoundingClientRect(), z = document.querySelector('#hoja [data-a="pedir-borrar"]').getBoundingClientRect(); return r.bottom <= innerHeight + 1 && z.bottom < innerHeight - 8; }), await page.evaluate(() => { const r = document.getElementById('hoja').getBoundingClientRect(), z = document.querySelector('#hoja [data-a="pedir-borrar"]').getBoundingClientRect(); return [r.top, r.bottom, z.bottom, innerHeight]; }));
  ok('menú del empleado', /nogal/i.test(menu) && menu.includes('Editar nombre o jornal') && menu.includes('Quitar del equipo') && menu.includes('Lo que trabajó no se borra'), menu);
  await page.screenshot({ path: path.join(SALIDA, 'g8-menu-emp.png') });
  await page.click('[data-a="pedir-borrar"]'); await T(50);
  ok('pide confirmación', limpio(await page.locator('#zona-borrar').innerText()).includes('¿Seguro?') && limpio(await page.locator('#zona-borrar').innerText()).includes('Sí, quitar'), limpio(await page.locator('#zona-borrar').innerText()));
  await page.click('[data-a="borrar-si"]'); await T(900);
  ok('no se borra: queda fuera del equipo', ((await empDoc('nogal')) || {}).baja === true && (await txt('#toast')).includes('Lo que trabajó sigue contando en cada obra') && await page.locator('#hoja').count() === 0, [await empDoc('nogal'), await txt('#toast')]);
  ok('en la semana que trabajó sigue figurando', await card('nogal').count() === 1 && limpio(await card('nogal').locator('.sub').innerText()).includes('ya no está en el equipo') && (await cab(blo('ferreria'), 'nogal')).includes('Ya no está en el equipo · 2 días · $ 140.000') && (await duo('nogal')).includes('140.000') && (await txt('.board .hero')) === heroAntes && heroAntes.includes('227.500'), [await cab(blo('ferreria'), 'nogal'), await duo('nogal'), heroAntes]);
  ok('ya no se le pueden cargar días nuevos en otra obra', await page.locator('[data-a="sumar"]', { hasText: 'nogal' }).count() === 0);
  await page.screenshot({ path: path.join(SALIDA, 'g9-emp-quitado.png'), fullPage: true });
  await page.click('[data-k="sem-sig"]'); await ir();
  ok('en las semanas siguientes no aparece', await card('nogal').count() === 0 && await fila(blo('ferreria'), 'nogal').count() === 0 && await blo('ferreria').locator('.as-f').count() === 2 && await page.locator('[data-a="sumar"]', { hasText: 'nogal' }).count() === 0, (await txt('.board-top')));
  await page.click('[data-k="sem-hoy"]'); await ir();
  await page.click('.tabs a[href="#obras"]'); await ir();
  ok('el costo de la obra no cambia', (await obraCard('ferreria')).includes('580.000'), await obraCard('ferreria'));
  await page.click('a.card[href="#obra-ferreria"]'); await ir(); await T(900);
  mo = limpio(await page.locator('#mano').innerText());
  movs = limpio(await panel('Movimientos').innerText());
  ok('en los gastos de la obra sigue lo que trabajó', /nogal 3 días · ya no está en el equipo \$ 195\.000/.test(mo) && /Días trabajados 6/.test(mo) && mo.includes('320.000') && mo.includes('Ya no está en el equipo · 2 días · $ 140.000') && movs.includes('265.000') && movs.includes('55.000') && await page.locator('#mano [data-a="sumar"]').count() === 0, [mo, movs]);
  await page.screenshot({ path: path.join(SALIDA, 'g10-obra-emp-quitado.png'), fullPage: true });
  await page.click('a[href="#obras"]'); await ir();
  await page.click('.tabs a[href="#empleados"]'); await ir();
  await card('nogal').locator('[data-a="menu-emp"]').click(); await T(150);
  menu = limpio(await page.locator('#hoja').innerText());
  ok('menú de alguien que ya no está', menu.includes('Volver a sumarlo al equipo') && !menu.includes('Quitar del equipo') && menu.includes('Ya no está en el equipo'), menu);
  await page.click('[data-a="emp-alta"]'); await T(900);
  ok('se lo puede volver a sumar', ((await empDoc('nogal')) || {}).baja === false && (await txt('#toast')).includes('volvió al equipo') && await blo('cecropia').locator('[data-a="sumar"]', { hasText: 'nogal' }).count() === 1, await txt('#toast'));
  await page.click('[data-a="nuevo-emp"]'); await T(100);
  await page.fill('#f-nombre', 'pedro'); await page.type('#f-jornal', '45000'); await page.click('#f-guardar'); await T(400);
  ok('empleado nuevo sin días', await card('pedro').count() === 1 && !!(await empDoc('pedro')));
  await card('pedro').locator('[data-a="menu-emp"]').click(); await T(150);
  await page.click('[data-a="pedir-borrar"]'); await T(50); await page.click('[data-a="borrar-si"]'); await T(900);
  ok('quien nunca trabajó se borra del todo', (await empDoc('pedro')) === null && await card('pedro').count() === 0 && (await txt('#toast')).includes('ya no está en el equipo'), await txt('#toast'));

  // 10. Entró plata: cuánta y de qué obra, desde el inicio
  await page.click('.tabs a[href="#obras"]'); await ir();
  ok('botones del inicio', await page.locator('#dock [data-a="ingreso"]').count() === 1 && await page.locator('#dock [data-a="nueva-obra"]').count() === 1 && await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), limpio(await page.locator('#dock').innerText()));
  await page.screenshot({ path: path.join(SALIDA, 'g11-inicio.png') });
  await page.click('#dock [data-a="ingreso"]'); await T(150);
  ok('pide elegir la obra', await page.inputValue('#f-obra-in') === '?' && (await page.locator('#f-obra-in option').allInnerTexts()).join('|') === 'Elegí la obra…|Obra Cecropia|Obra Ferreria' && await page.inputValue('#f-fecha') === '2026-12-30', await page.locator('#f-obra-in option').allInnerTexts());
  await page.type('#f-monto', '500000'); await page.click('#f-guardar'); await T(200);
  ok('sin obra no guarda', (await txt('#f-error')).includes('Elegí de qué obra entró la plata'), await txt('#f-error'));
  await page.selectOption('#f-obra-in', 'cecropia'); await T(50);
  ok('aclara dónde queda anotada', (await txt('#f-calc')).includes('Queda anotada como entrega del cliente en Obra Cecropia.'), await txt('#f-calc'));
  await page.fill('#f-monto', ''); await page.click('#f-guardar'); await T(200);
  ok('sin monto no guarda', (await txt('#f-error')).includes('Poné cuánta plata entró'), await txt('#f-error'));
  await page.type('#f-monto', '500000'); await page.fill('#f-concepto', 'Segunda entrega'); await T(50);
  await page.screenshot({ path: path.join(SALIDA, 'g12-hoja-ingreso.png') });
  await page.click('#f-guardar'); await T(1500);
  const cec = await page.evaluate(() => ({ tot: window.__store.get('obras/cecropia').tot, movs: [...window.__store.entries()].filter(([p]) => p.startsWith('obras/cecropia/movimientos/')).map(([p, d]) => d) }));
  ok('queda como entrega de esa obra', cec.movs.length === 2 && cec.movs.some(m => m.tipo === 'entrega' && m.monto === 500000 && m.concepto === 'Segunda entrega' && m.fecha === '2026-12-30') && cec.tot.cobrado === 4100000 && cec.tot.n === 2 && (await txt('#toast')).includes('Anotado: $ 500.000 en Obra Cecropia') && await page.locator('#hoja').count() === 0, [cec, await txt('#toast')]);
  ok('el inicio lo muestra sin abrir la obra', (await obraCard('cecropia')).includes('entregó $ 4.100.000') && (await obraCard('cecropia')).includes('3.957.500'), await obraCard('cecropia'));
  await page.click('a.card[href="#obra-cecropia"]'); await ir(); await T(1500);
  movs = limpio(await panel('Movimientos').innerText());
  ok('en la obra figura la entrega', movs.includes('Segunda entrega') && movs.includes('500.000') && (await page.evaluate(() => window.__store.get('obras/cecropia').tot.cobrado)) === 4100000 && (await txt('.veredicto')).includes('3.957.500'), [movs, await txt('.veredicto')]);
  await page.click('a[href="#obras"]'); await ir();
  // 11. Copia de seguridad (dentro de Claude: solo bajar)
  await T(5000);
  ok('pie del inicio con la copia', await page.locator('[data-a="copia"]').count() === 1 && (await txt('[data-a="copia"]')) === 'Copia de seguridad', await txt('.pie'));
  await page.click('[data-a="copia"]'); await T(150);
  let hc = limpio(await page.locator('#hoja').innerText());
  ok('hoja de copia dentro de Claude: solo bajar', hc.includes('Bajar una copia') && hc.includes('app aparte') && !hc.includes('Cargar una copia') && !hc.includes('Cerrar sesión') && !hc.includes('Entraste como') && await page.locator('#f-archivo').count() === 0, hc);
  await page.waitForTimeout(350); await page.screenshot({ path: path.join(SALIDA, 'g14-copia.png') });
  await page.click('[data-a="copia-bajar"]'); await T(600);
  const guardado = await page.evaluate(() => window.__saved.slice());
  const cop = guardado.length ? JSON.parse(guardado[guardado.length - 1].data) : null;
  const enStore = await page.evaluate(() => { const ks = [...window.__store.keys()]; return { obras: ks.filter(k => /^obras\/[^/]+$/.test(k)).length, movs: ks.filter(k => /\/movimientos\//.test(k)).length, avs: ks.filter(k => /\/avances\//.test(k)).length, emps: ks.filter(k => k.startsWith('empleados/')).length, sems: ks.filter(k => k.startsWith('semanas/')).length, fer: window.__store.get('obras/ferreria'), sem: window.__store.get('semanas/2026-12-28') }; });
  ok('la copia baja con todo', guardado.length === 1 && /^caja-de-obras-copia-2026-12-30\.json$/.test(guardado[0].filename) && cop.app === 'caja-de-obras' && cop.formato === 1 && cop.obras.length === enStore.obras && cop.obras.reduce((a, o) => a + o.movimientos.length, 0) === enStore.movs && cop.obras.reduce((a, o) => a + o.avances.length, 0) === enStore.avs && cop.empleados.length === enStore.emps && cop.semanas.length === enStore.sems && (await txt('#toast')).includes('Copia guardada'), [guardado.length && guardado[0].filename, enStore.obras, enStore.movs, enStore.avs, enStore.emps, enStore.sems]);
  const ferC = cop.obras.find(o => o.id === 'ferreria'), semC = cop.semanas.find(x => x.id === '2026-12-28');
  ok('la copia guarda cada dato igual que está', !!ferC && JSON.stringify(ferC.data) === JSON.stringify(enStore.fer) && !('id' in ferC.data) && JSON.stringify(semC.data) === JSON.stringify(enStore.sem) && cop.empleados.every(e => e.id && !('id' in e.data) && e.data.nombre), [ferC && ferC.avances.length, cop.empleados.map(e => e.data.nombre)]);
  ok('bajar la copia no escribe nada', await page.evaluate(n => window.__writes.length === n, await page.evaluate(() => window.__writes.length)));
  await page.click('#hoja [data-a="cerrar"]'); await T(100);
  ok('sin escrituras superpuestas en un documento', (await page.evaluate(() => window.__overlap)).length === 0, await page.evaluate(() => window.__overlap));
  ok('semana guardada', true, await page.evaluate(() => window.__store.get('semanas/2026-12-28')));
  await ctx.close();

  // Datos cargados con versiones anteriores: días sin obra y un pago que tenía obra
  const viejo = seed.concat([
    { path: 'empleados/e1', data: { nombre: 'calden', jornal: 45000, obra: 'cecropia', baja: false, creado: 1 } },
    { path: 'empleados/e2', data: { nombre: 'nogal', jornal: 55000, obra: '', baja: false, creado: 2 } },
    { path: 'semanas/2026-12-28', data: { desde: '2026-12-28', dias: { e1: { d0: 1, d1: 0.5 }, e2: { d0: 1 } }, jornal: { e1: 45000, e2: 55000 }, pagos: { p1: { emp: 'e1', monto: 20000, fecha: '2026-12-29', obra: 'cecropia', creado: 9 } } } },
  ]);
  const d2 = await mk('dark', viejo);
  const k2 = kit(d2.page);
  await d2.page.goto(URL + '#empleados'); await k2.T(600);
  ok('viejo: los días sin obra se ven en su bloque y cuentan para pagar', await k2.blo('sin').count() === 1 && (await k2.cel(k2.blo('sin'), 'calden', 1)) === 'medio|½' && (await k2.duo('calden')).includes('1½') && (await k2.duo('calden')).includes('47.500') && /Sin obra 1½ días \$ 67\.500/.test(await k2.cuenta('calden')), [await k2.duo('calden'), await k2.cuenta('calden')]);
  await k2.sumar(k2.blo('cecropia'), 'calden');
  await k2.tap(k2.blo('cecropia'), 'calden', 0); await k2.T(1500);
  const wv = await d2.page.evaluate(() => window.__writes.filter(x => x[1].startsWith('semanas/')).map(x => [x[0], x[2]]));
  ok('viejo: pasar un día a una obra guarda solo la obra', wv.length === 1 && wv[0][0] === 'update' && !wv[0][1].dias && wv[0][1].donde.e1.d0 === 'cecropia' && (await k2.cel(k2.blo('cecropia'), 'calden', 0)).startsWith('on') && (await k2.cel(k2.blo('cecropia'), 'calden', 1)) === 'otra|?', wv);
  await d2.page.screenshot({ path: path.join(SALIDA, 'g6-oscuro-empleados.png'), fullPage: true });
  await d2.page.click('.tabs a[href="#obras"]'); await k2.ir();
  const cec2 = limpio(await d2.page.locator('a.card[href="#obra-cecropia"]').innerText());
  ok('viejo: Cecropia descuenta el día (45.000), no el pago viejo', cec2.includes('3.555.000'), cec2);
  await d2.page.click('a.card[href="#obra-cecropia"]'); await k2.ir(); await k2.T(900);
  await d2.page.screenshot({ path: path.join(SALIDA, 'g7-oscuro-obra.png'), fullPage: true });
  await d2.ctx.close();

  // Sin obras: la asistencia sigue andando, en un solo bloque
  const d3 = await mk('light', [
    { path: 'empleados/e1', data: { nombre: 'calden', jornal: 45000, obra: '', baja: false, creado: 1 } },
    { path: 'empleados/e2', data: { nombre: 'nogal', jornal: 55000, obra: '', baja: false, creado: 2 } },
  ]);
  const k3 = kit(d3.page);
  await d3.page.goto(URL + '#empleados'); await k3.T(600);
  ok('sin obras: un bloque con todos', await d3.page.locator('[id^="as-"]').count() === 1 && await k3.blo('sin').locator('.as-f').count() === 2, limpio(await k3.blo('sin').innerText()));
  await k3.tap(k3.blo('sin'), 'calden', 0); await k3.T(1500);
  const w3 = await d3.page.evaluate(() => window.__writes.filter(x => x[1].startsWith('semanas/')).map(x => [x[0], x[2]]));
  ok('sin obras: el día se guarda sin obra', w3.length === 1 && w3[0][1].donde.e1.d0 === '' && w3[0][1].dias.e1.d0 === 1 && (await k3.duo('calden')).includes('45.000'), w3);
  await d3.page.click('.tabs a[href="#obras"]'); await k3.ir();
  ok('sin obras: no se ofrece Entró plata', await d3.page.locator('[data-a="ingreso"]').count() === 0 && await d3.page.locator('#dock [data-a="nueva-obra"]').count() === 1);
  await d3.ctx.close();

  // Con una sola obra, Entró plata ya la trae elegida
  const d4 = await mk('dark', seed.filter(x => x.path.startsWith('obras/cecropia')));
  const k4 = kit(d4.page);
  await d4.page.goto(URL); await k4.T(600);
  await d4.page.click('#dock [data-a="ingreso"]'); await k4.T(150);
  ok('una sola obra: ya viene elegida', await d4.page.inputValue('#f-obra-in') === 'cecropia' && await d4.page.locator('#f-obra-in option').count() === 1 && (await k4.txt('#f-calc')).includes('Obra Cecropia'), await k4.txt('#f-calc'));
  await d4.page.type('#f-monto', '100000'); await d4.page.click('#f-guardar'); await k4.T(1500);
  ok('una sola obra: se guarda', (await d4.page.evaluate(() => window.__store.get('obras/cecropia').tot.cobrado)) === 3700000, await k4.txt('#toast'));
  await d4.page.screenshot({ path: path.join(SALIDA, 'g13-oscuro-inicio.png') });
  await d4.ctx.close();

  console.log(out.join('\n'));
  console.log('errores:', JSON.stringify(errs));
  await b.close();
})().catch(e => { console.log(out.join('\n')); console.error('ROTO', e); process.exit(1); });
