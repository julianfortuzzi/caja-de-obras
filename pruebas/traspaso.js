// Traspaso de datos: se baja la copia en la versión de Claude (simulada) y se carga en la app aparte (Firebase local).
// Después se compara lo que muestra cada una, pantalla por pantalla.
// Uso: node pruebas/traspaso.js [archivo-con-datos.js]   (sin archivo usa datos inventados)
const { chromium, AQUI, REPO, SALIDA, AUTH, PROY, FS, out, ok, limpio, espera, hasta, servidor, armar, lista, uno, crearUsuario, path, fs } = require('./comun.js');
const { mock } = require('./simulador.js');
const real = require(process.argv[2] ? path.resolve(process.argv[2]) : './semilla-traspaso.js');
(async () => {
  await fetch(AUTH + '/emulator/v1/projects/' + PROY + '/accounts', { method: 'DELETE' });
  await fetch(FS + '/emulator/v1/projects/' + PROY + '/databases/(default)/documents', { method: 'DELETE' });
  const u = await (await fetch(AUTH + '/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-clave', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'dueno@prueba.test', password: 'clave-uno-123', returnSecureToken: true }) })).json();
  const base = 'usuarios/' + u.localId + '/';
  const DIR = path.join(SALIDA, 'sitio7'); armar(DIR, null);
  const s = await servidor(DIR, 4180, '/caja-de-obras');
  const b = await chromium.launch(); const errs = [];
  const opciones = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, timezoneId: 'America/Argentina/Buenos_Aires', locale: 'es-AR' };
  const obras = real.filter(x => /^obras\/[^/]+$/.test(x.path)).map(x => x.path.split('/')[1]);

  // lo que muestra cada pantalla, igual para las dos versiones
  async function recorrer(page, nombre) {
    const v = {}; const txt = async () => limpio(await page.locator('#view').innerText());
    const quieto = async () => { let a = ''; for (let i = 0; i < 40; i++) { await espera(250); const t = await txt(); if (t === a && !/Cargando/.test(t)) return t; a = t; } return a; };
    await page.click('.tabs a[href="#obras"]').catch(() => {}); v.inicio = await quieto();
    await page.screenshot({ path: path.join(SALIDA, 'k-' + nombre + '-inicio.png'), fullPage: true });
    for (const id of obras) {
      await page.click('a.card[href="#obra-' + id + '"]'); await espera(900); v['obra ' + id] = await quieto();
      if (id === obras[1]) await page.screenshot({ path: path.join(SALIDA, 'k-' + nombre + '-obra.png'), fullPage: true });
      await page.click('a[href="#obras"]'); await quieto();
    }
    await page.click('.tabs a[href="#empleados"]'); v['empleados, esta semana'] = await quieto();
    await page.click('[data-k="sem-ant"]'); v['empleados, semana anterior'] = await quieto();
    await page.screenshot({ path: path.join(SALIDA, 'k-' + nombre + '-empleados.png'), fullPage: true });
    await page.click('.tabs a[href="#obras"]'); await quieto();
    return v;
  }

  // ---------- 1. Versión de Claude: se recorre y se baja la copia ----------
  const cA = await b.newContext(opciones); const pA = await cA.newPage();
  pA.on('pageerror', e => errs.push('claude pageerror: ' + e.message));
  pA.on('console', m => { if (m.type() === 'error') errs.push('claude console: ' + m.text().slice(0, 200)); });
  await pA.addInitScript(mock, real);
  await pA.goto('file://' + path.join(REPO, 'index.html'));
  await pA.waitForSelector('.cards');
  const vA = await recorrer(pA, 'claude');
  const antes = await pA.evaluate(() => window.__writes.length);
  await pA.click('[data-a="copia"]'); await pA.waitForSelector('[data-a="copia-bajar"]'); await pA.click('[data-a="copia-bajar"]');
  await hasta(() => pA.evaluate(() => window.__saved.length === 1), 5000);
  const guardado = await pA.evaluate(() => window.__saved[0]);
  const archivo = path.join(SALIDA, 'copia-de-prueba.json'); fs.writeFileSync(archivo, guardado.data);
  const copia = JSON.parse(guardado.data);
  const cuenta = c => ({ obras: c.obras.length, movs: c.obras.reduce((a, o) => a + o.movimientos.length, 0), avs: c.obras.reduce((a, o) => a + o.avances.length, 0), emps: c.empleados.length, sems: c.semanas.length });
  const enOrigen = { obras: obras.length, movs: real.filter(x => /\/movimientos\//.test(x.path)).length, avs: real.filter(x => /\/avances\//.test(x.path)).length, emps: real.filter(x => x.path.startsWith('empleados/')).length, sems: real.filter(x => x.path.startsWith('semanas/')).length };
  ok('la copia trae todo lo que hay', JSON.stringify(cuenta(copia)) === JSON.stringify(enOrigen), [cuenta(copia), enOrigen]);
  const escribio = await pA.evaluate(n => window.__writes.slice(n).map(w => w[0] + ' ' + w[1]), antes);
  ok('bajar la copia no cambia nada en la versión de Claude', escribio.length === 0, escribio);

  // ---------- 2. App aparte: se carga la copia ----------
  const cB = await b.newContext(opciones); const pB = await cB.newPage();
  pB.on('pageerror', e => errs.push('aparte pageerror: ' + e.message));
  pB.on('console', m => { if (m.type() === 'error') errs.push('aparte console: ' + m.text().slice(0, 200)); });
  await pB.goto('http://127.0.0.1:4180/caja-de-obras/');
  await pB.waitForSelector('#a-correo'); await pB.fill('#a-correo', 'dueno@prueba.test'); await pB.fill('#a-clave', 'clave-uno-123'); await pB.click('#a-entrar');
  await pB.waitForSelector('[data-a="copia"]');
  await pB.click('[data-a="copia"]'); await pB.waitForSelector('[data-a="copia-elegir"]');
  await pB.setInputFiles('#f-archivo', archivo);
  await pB.waitForSelector('[data-a="copia-cargar"]');
  const resumen = limpio(await pB.locator('#f-copia').innerText());
  const t0 = Date.now();
  await pB.click('[data-a="copia-cargar"]');
  await pB.waitForSelector('#hoja', { state: 'detached', timeout: 60000 });
  ok('la copia se carga entera', (await pB.locator('#toast').innerText()).includes('Copia cargada'), [resumen, Date.now() - t0]);

  // ---------- 3. En la nube quedó lo mismo ----------
  const igual = (a, b2) => JSON.stringify(ordenar(a)) === JSON.stringify(ordenar(b2));
  const ordenar = o => Array.isArray(o) ? o.map(ordenar) : o && typeof o === 'object' ? Object.keys(o).sort().reduce((r, k) => { r[k] = ordenar(o[k]); return r; }, {}) : o;
  const dif = [];
  for (const x of real) { const d = await uno(base + x.path); if (!d || !igual(d, x.data)) dif.push(x.path); }
  const total = (await lista(base + 'obras')).length + (await lista(base + 'empleados')).length + (await lista(base + 'semanas')).length;
  ok('en la nube quedó cada dato igual al original', dif.length === 0 && total === enOrigen.obras + enOrigen.emps + enOrigen.sems, [dif, total]);

  // ---------- 4. Las dos muestran lo mismo ----------
  const vB = await recorrer(pB, 'aparte');
  const norm = t => t.replace('Cuenta y copia de seguridad', 'Copia de seguridad');
  for (const k of Object.keys(vA)) {
    const a = norm(vA[k]), b2 = norm(vB[k] || '');
    let i = 0; while (i < a.length && a[i] === b2[i]) i++;
    ok('misma pantalla: ' + k.replace(/obra .*/, m => 'obra ' + (obras.indexOf(m.slice(5)) + 1)), a === b2 && a.length > 40, a === b2 ? a.length + ' letras' : { claude: a.slice(Math.max(0, i - 40), i + 80), aparte: b2.slice(Math.max(0, i - 40), i + 80) });
  }
  // después de recorrer, la app se pone al día sola: los totales guardados no cambian respecto del original salvo lo que ya recalcula sola en Claude
  const escribioA = await pA.evaluate(() => window.__writes.map(w => w[0] + ' ' + w[1]));
  ok('recorrer la versión de Claude no escribe nada', escribioA.length === 0, escribioA);
  const dif2 = [];
  for (const x of real) { const d = await uno(base + x.path); if (!d || !igual(d, x.data)) dif2.push(x.path); }
  ok('recorrer la app aparte tampoco cambia los datos', dif2.length === 0, dif2);
  const raros = errs.filter(e => !/ERR_INTERNET_DISCONNECTED/.test(e));
  ok('sin errores', raros.length === 0, raros);
  console.log(out.join('\n'));
  await b.close(); s.cerrar();
})().catch(e => { console.log(out.join('\n')); console.error('ROTO', e); process.exit(1); });
