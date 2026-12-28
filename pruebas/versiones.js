// Prueba de la app instalada: versiones nuevas, servidor lento o caído, sin configurar y pantalla angosta.
const { chromium, AQUI, REPO, SALIDA, AUTH, PROY, FS, out, ok, limpio, espera, hasta, servidor, armar, lista, uno, crearUsuario, path, fs } = require('./comun.js');

(async () => {
  await fetch(AUTH + '/emulator/v1/projects/' + PROY + '/accounts', { method: 'DELETE' });
  await fetch(FS + '/emulator/v1/projects/' + PROY + '/databases/(default)/documents', { method: 'DELETE' });
  const u1 = await (await fetch(AUTH + '/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-clave', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'dueno@prueba.test', password: 'clave-uno-123', returnSecureToken: true }) })).json();
  const base = 'usuarios/' + u1.localId + '/';
  const DIR = path.join(SALIDA, 'sitio2'), WEB = 'http://127.0.0.1:4174/';
  const v1 = armar(DIR, 'v1');
  const s = await servidor(DIR, 4174);
  const b = await chromium.launch(); const errs = [];
  const mk = async (nombre, ancho = 390, alto = 844, scheme = 'light') => {
    const ctx = await b.newContext({ viewport: { width: ancho, height: alto }, deviceScaleFactor: 1, colorScheme: scheme, isMobile: true, hasTouch: true, timezoneId: 'America/Argentina/Buenos_Aires', locale: 'es-AR' });
    const page = await ctx.newPage();
    page.on('pageerror', e => errs.push(nombre + ' pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error' || /Content Security Policy/i.test(m.text())) errs.push(nombre + ' console: ' + m.text().slice(0, 300)); });
    return { ctx, page,
      txt: async sel => limpio(await page.locator(sel).first().innerText()),
      ver: (sel, texto, ms = 8000) => hasta(async () => limpio(await page.locator(sel).first().innerText()).toLowerCase().includes(texto.toLowerCase()), ms),
      entrar: async () => { await page.waitForSelector('#a-correo'); await page.fill('#a-correo', 'dueno@prueba.test'); await page.fill('#a-clave', 'clave-uno-123'); await page.click('#a-entrar'); await page.waitForSelector('.acceso', { state: 'detached', timeout: 10000 }); },
      version: () => page.evaluate(() => document.querySelector('meta[name="caja:version"]').content),
      controlada: () => hasta(() => page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return !!(r && r.active && navigator.serviceWorker.controller && !r.installing && !r.waiting); }), 15000),
      caches: () => page.evaluate(() => caches.keys()),
    };
  };

  // ---------- A. Primera vez ----------
  const d = await mk('cel'); const page = d.page;
  await page.goto(WEB); await d.entrar();
  await page.click('[data-a="nueva-obra"]'); await page.waitForSelector('#f-nombre');
  await page.fill('#f-nombre', 'Obra Uno'); await page.type('#f-presupuesto', '1000000'); await page.click('#f-guardar');
  await page.waitForFunction(() => location.hash.startsWith('#obra-'), null, { timeout: 10000 });
  await page.click('a[href="#obras"]'); await d.ver('.cards', 'Obra Uno');
  ok('v1 abierta', await d.ver('[data-a="copia"]', '(v1)') && await d.version() === v1, await d.txt('[data-a="copia"]'));
  ok('queda instalada (service worker a cargo)', await d.controlada());
  await espera(1200);
  ok('recién instalada no ofrece actualizar', await page.locator('#nube-aviso').count() === 0);
  const c1 = await d.caches();
  ok('una sola copia guardada', c1.length === 1 && /^caja-/.test(c1[0]), c1);

  // ---------- B. Sale una versión nueva con la app abierta ----------
  const v2 = armar(DIR, 'v2');
  ok('la versión cambia al cambiar la página', v2 !== v1, [v1, v2]);
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));   // como al volver a la app
  ok('avisa que hay versión nueva', await hasta(async () => await page.locator('button#nube-aviso').count() === 1 && limpio(await page.locator('#nube-aviso').innerText()) === 'Versión nueva · Actualizar', 20000), await page.locator('#nube-aviso').innerText().catch(() => ''));
  ok('mientras tanto sigue la vieja en pantalla', (await d.txt('[data-a="copia"]')).includes('(v1)'));
  await page.screenshot({ path: path.join(SALIDA, 'i1-version-nueva.png') });
  await Promise.all([page.waitForEvent('load'), page.click('#nube-aviso')]);
  ok('al tocar Actualizar carga la nueva, sin volver a pedir la clave', await d.ver('[data-a="copia"]', '(v2)') && await d.version() === v2 && await page.locator('.acceso').count() === 0, await d.txt('[data-a="copia"]'));
  await espera(1500);
  ok('y ya no ofrece actualizar', await page.locator('#nube-aviso').count() === 0);
  const c2 = await d.caches();
  ok('se borró la copia vieja', c2.length === 1 && c2[0] !== c1[0], c2);

  // ---------- C. Sin señal abre la versión nueva ----------
  await d.ctx.setOffline(true);
  let tC = Date.now();
  await page.reload();
  ok('sin señal la página abre enseguida desde lo guardado', await hasta(async () => await page.locator('#view').count() === 1 && await d.version() === v2, 5000) && Date.now() - tC < 5000, Date.now() - tC);
  ok('sin señal abre la última versión con los datos guardados, sin pedir la clave', await d.ver('[data-a="copia"]', '(v2)', 12000) && await d.ver('.cards', 'Obra Uno') && await page.locator('.acceso').count() === 0, [Date.now() - tC, await d.txt('#view').catch(e => String(e))]);
  ok('sin señal desde el arranque: a los 10 segundos avisa que puede estar desactualizado', await d.ver('#view', 'lo que ves puede estar desactualizado', 14000), await d.txt('#view'));
  await page.click('#dock [data-a="ingreso"]'); await page.waitForSelector('#f-monto'); await page.type('#f-monto', '5000'); await page.click('#f-guardar');
  ok('sin señal desde el arranque: la plata que entra se anota igual', await d.ver('.cards', 'entregó $ 5.000') && await hasta(async () => await page.locator('#nube-aviso').count() === 1 && (await d.txt('#nube-aviso')) === 'Sin conexión', 6000), await d.txt('.cards'));
  ok('todavía no está en la nube', (await lista(base + 'obras'))[0].data.tot.cobrado === 0);
  await d.ctx.setOffline(false);
  ok('y sube sola al volver la señal', await hasta(async () => { const o = (await lista(base + 'obras'))[0]; return o && o.data.tot.cobrado === 5000 && (await lista(base + 'obras/' + o.id + '/movimientos')).length === 1; }, 30000, 500), (await lista(base + 'obras')).map(o => o.data.tot));
  ok('la pastilla se va', await hasta(async () => await page.locator('#nube-aviso').count() === 0, 10000));

  // ---------- D. El servidor contesta mal ----------
  s.estado.falla = true;
  await page.reload();
  ok('con el servidor caído abre la copia guardada', await d.ver('[data-a="copia"]', '(v2)', 12000), await page.locator('body').innerText().then(limpio).catch(e => String(e)));
  s.estado.falla = false;

  // ---------- E. Internet lenta: no se queda esperando ----------
  const v3 = armar(DIR, 'v3');
  s.estado.demora = 7000;
  let t0 = Date.now();
  await page.reload();
  await d.ver('[data-a="copia"]', '(v', 15000);
  const tardo = Date.now() - t0;
  ok('con internet lenta abre la copia guardada a los ~4 segundos', (await d.txt('[data-a="copia"]')).includes('(v2)') && tardo >= 3800 && tardo < 6800, tardo);
  ok('y cuando termina de bajar la nueva, avisa', await hasta(async () => await page.locator('button#nube-aviso').count() === 1, 30000), await d.caches());
  t0 = Date.now();
  await Promise.all([page.waitForEvent('load'), page.click('#nube-aviso')]);
  ok('Actualizar con internet lenta muestra la nueva desde lo guardado', await d.ver('[data-a="copia"]', '(v3)', 15000) && await d.version() === v3, [await d.txt('[data-a="copia"]'), Date.now() - t0]);
  s.estado.demora = 0;
  await espera(8000);   // termina el pedido lento que quedó en camino

  // ---------- F. Abrir la app después de una actualización: ya sale la nueva, sin aviso ----------
  const c3 = await d.caches();
  const v4 = armar(DIR, 'v4');
  await page.goto('about:blank'); await page.goto(WEB);
  ok('al abrirla de nuevo ya está la nueva', await d.ver('[data-a="copia"]', '(v4)', 12000) && await d.version() === v4, await d.txt('[data-a="copia"]'));
  ok('se instala la versión nueva por detrás', await hasta(async () => { const c = await d.caches(); return c.length === 1 && c[0] !== c3[0] && await d.controlada(); }, 20000), [c3, await d.caches()]);
  await espera(1500);
  ok('sin ofrecer actualizar (ya es la nueva)', await page.locator('#nube-aviso').count() === 0);
  const pedidosAntes = s.estado.pedidos.length;
  await page.reload(); await d.ver('[data-a="copia"]', '(v4)');
  const nuevos = s.estado.pedidos.slice(pedidosAntes);
  ok('al reabrir, del servidor solo se pide la página y el service worker', nuevos.every(p => p === '/index.html' || p === '/sw.js'), nuevos);

  // ---------- G. Pantalla angosta (320) y modo oscuro ----------
  const n = await mk('angosto', 320, 640, 'dark');
  await n.page.goto(WEB);
  await n.page.waitForSelector('#a-correo'); await n.page.screenshot({ path: path.join(SALIDA, 'i2-entrada-oscuro-320.png') });
  const desborde = await n.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok('la entrada entra en 320 de ancho', desborde <= 0, desborde);
  await n.entrar(); await n.ver('[data-a="copia"]', '(v4)'); await n.controlada();
  await n.ver('.cards', 'Obra Uno');
  await n.page.screenshot({ path: path.join(SALIDA, 'i5-inicio-oscuro-320.png'), fullPage: true });
  armar(DIR, 'v5');
  await n.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await hasta(async () => await n.page.locator('button#nube-aviso').count() === 1, 20000);
  const geo = await n.page.evaluate(() => { const r = e => { const b = e.getBoundingClientRect(); return { x: Math.round(b.left), y: Math.round(b.top), der: Math.round(b.right), abajo: Math.round(b.bottom) }; }; const p = document.getElementById('nube-aviso'); return { pastilla: r(p), cab: r(document.getElementById('cab')), enc: r(document.querySelector('claude-header')), cortado: p.scrollWidth > p.clientWidth }; });
  ok('en 320 la pastilla entra en el encabezado sin tapar la marca ni cortarse', geo.pastilla.x >= geo.cab.der && geo.pastilla.der <= 320 && geo.pastilla.y >= 0 && geo.pastilla.abajo <= geo.enc.abajo && !geo.cortado, geo);
  await n.page.screenshot({ path: path.join(SALIDA, 'i3-version-oscuro-320.png') });
  await n.ctx.close(); await d.ctx.close();

  // ---------- H. Sin configurar ----------
  const DIR3 = path.join(SALIDA, 'sitio3');
  armar(DIR3, null, path.join(AQUI, 'config.vacia.js'));
  const s3 = await servidor(DIR3, 4175);
  const sc = await mk('sin-config');
  await sc.page.goto('http://127.0.0.1:4175/');
  ok('sin configurar: lo dice y no muestra la entrada', await sc.ver('.acceso', 'Falta conectar esta app') && await sc.page.locator('#a-correo').count() === 0, await sc.txt('.acceso'));
  ok('sin configurar: no manda nada a Firebase', !s3.estado.pedidos.some(p => /googleapis|identitytoolkit/.test(p)));
  await sc.page.screenshot({ path: path.join(SALIDA, 'i4-sin-configurar.png') });
  await sc.ctx.close();

  const esperado = e => /ERR_INTERNET_DISCONNECTED/.test(e) || /Could not reach Cloud Firestore backend/.test(e) || /status of 500/.test(e);
  const raros = errs.filter(e => !esperado(e));
  ok('sin errores fuera de los esperados', raros.length === 0, raros);
  console.log(out.join('\n'));
  console.log('errores raros:', JSON.stringify(raros, null, 1));
  await b.close(); s.cerrar(); s3.cerrar();
})().catch(e => { console.log(out.join('\n')); console.error('ROTO', e); process.exit(1); });
