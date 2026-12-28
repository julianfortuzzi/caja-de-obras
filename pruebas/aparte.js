// La app aparte de punta a punta contra Firebase local: entrada, datos, dos aparatos, otra cuenta, copia, sin señal.
const { chromium, AQUI, REPO, SALIDA, AUTH, PROY, FS, out, ok, limpio, espera, hasta, servidor, armar, lista, uno, crearUsuario, path, fs } = require('./comun.js');

(async () => {
  await fetch(FS + '/emulator/v1/projects/' + PROY + '/databases/(default)/documents', { method: 'DELETE' });
  await fetch(AUTH + '/emulator/v1/projects/' + PROY + '/accounts', { method: 'DELETE' });
  const u1 = await crearUsuario('dueno@prueba.test', 'clave-uno-123'), u2 = await crearUsuario('otro@prueba.test', 'clave-dos-456');
  const DIR = path.join(SALIDA, 'sitio1'); armar(DIR, null);
  const s = await servidor(DIR, 4181), WEB = 'http://127.0.0.1:4181/';
  const base1 = 'usuarios/' + u1.localId + '/', base2 = 'usuarios/' + u2.localId + '/';
  const b = await chromium.launch(); const errs = [];
  const mk = async (nombre, scheme = 'light') => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, colorScheme: scheme, isMobile: true, hasTouch: true, acceptDownloads: true, timezoneId: 'America/Argentina/Buenos_Aires', locale: 'es-AR' });
    const page = await ctx.newPage();
    page.on('pageerror', e => errs.push(nombre + ' pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error' || /Content Security Policy/i.test(m.text())) errs.push(nombre + ' console: ' + m.text().slice(0, 300)); });
    const k = {
      ctx, page,
      txt: async sel => limpio(await page.locator(sel).first().innerText()),
      ver: (sel, texto, ms = 8000) => hasta(async () => { const t = limpio(await page.locator(sel).first().innerText()); return typeof texto === 'string' ? t.toLowerCase().includes(texto.toLowerCase()) : texto.test(t); }, ms),
      entrar: async (correo, clave) => { await page.waitForSelector('#a-correo'); await page.fill('#a-correo', correo); await page.fill('#a-clave', clave); await page.click('#a-entrar'); },
      toast: () => page.locator('#toast').innerText().then(limpio).catch(() => ''),
    };
    return k;
  };

  // ---------- A. Entrada ----------
  const d1 = await mk('cel1'); const page = d1.page;
  await page.goto(WEB);
  await page.waitForSelector('.acceso #a-correo');
  ok('pide correo y clave antes de mostrar nada', await page.locator('.acceso').isVisible() && limpio(await page.locator('.acceso').innerText()).includes('Entrá con tu correo y tu clave'), limpio(await page.locator('.acceso').innerText()));
  await page.screenshot({ path: path.join(SALIDA, 'h0-entrada.png') });
  await page.click('#a-entrar');
  ok('sin correo avisa', (await d1.txt('#a-error')).includes('Poné tu correo'));
  await page.fill('#a-correo', 'dueno@prueba.test'); await page.fill('#a-clave', 'mal'); await page.click('#a-entrar');
  ok('clave equivocada', await d1.ver('#a-error', 'no coinciden'), await d1.txt('#a-error'));
  await page.fill('#a-clave', 'clave-uno-123'); await page.click('#a-entrar');
  await page.waitForSelector('.acceso', { state: 'detached', timeout: 10000 });
  ok('entra y arranca vacía, con el pie de cuenta', await d1.ver('#view', 'Todavía no hay obras') && await page.locator('[data-a="copia"]').count() === 1 && (await d1.txt('[data-a="copia"]')).includes('Cuenta y copia'), await d1.txt('#view'));

  // ---------- B. Cargar datos ----------
  await page.click('[data-a="nueva-obra"]'); await page.waitForSelector('#f-nombre');
  await page.fill('#f-nombre', 'Obra Uno'); await page.type('#f-presupuesto', '1000000'); await page.type('#f-entrega', '300000');
  await page.click('#f-guardar');
  await page.waitForFunction(() => location.hash.startsWith('#obra-'), null, { timeout: 10000 });
  const obraId = (await page.evaluate(() => location.hash)).slice(6);
  ok('obra creada y abierta', await d1.ver('#view', 'Entrega inicial') && await d1.ver('#view', '300.000'), obraId);
  await page.click('a[href="#obras"]');
  ok('tarjeta en el inicio', await d1.ver('#view', 'entregó $ 300.000'), await d1.txt('.cards'));
  await page.click('.tabs a[href="#empleados"]');
  for (const [n, j] of [['Ana', '50000'], ['Beto', '60000']]) {
    await page.waitForSelector('[data-a="nuevo-emp"]'); await page.click('[data-a="nuevo-emp"]'); await page.waitForSelector('#f-jornal');
    await page.fill('#f-nombre', n); await page.type('#f-jornal', j); await page.click('#f-guardar');
    await page.waitForSelector('#hoja', { state: 'detached' });
  }
  await hasta(async () => await page.locator('.card.emp').count() === 2);
  const blo = page.locator('#as-' + obraId);
  const fila = n => blo.locator('.as-f', { has: page.locator('.as-n b', { hasText: n }) });
  await blo.locator('[data-a="sumar"]', { hasText: 'Ana' }).click();
  await fila('Ana').locator('.dia[data-i="0"]').click(); await fila('Ana').locator('.dia[data-i="1"]').click();
  await blo.locator('[data-a="sumar"]', { hasText: 'Beto' }).click();
  await fila('Beto').locator('.dia[data-i="0"]').click(); await fila('Beto').locator('.dia[data-i="0"]').click();   // medio día
  ok('días marcados', await d1.ver('#as-' + obraId + ' .sub', '2½ días · $ 130.000'), await d1.txt('#as-' + obraId + ' .sub'));
  const semId = await page.evaluate(() => { const d = new Date(); const dia = (d.getDay() + 6) % 7; d.setDate(d.getDate() - dia); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); });
  const sem = await hasta(async () => { const s = await uno(base1 + 'semanas/' + semId); return s && s.dias && Object.keys(s.dias).length === 2 && Object.values(s.dias).some(x => x.d0 === 0.5) ? s : null; });
  ok('la semana quedó en Firestore con días, obra y jornal', !!sem && Object.values(sem.donde).every(x => Object.values(x).every(v => v === obraId)) && Object.values(sem.jornal).sort().join() === '50000,60000' && sem.desde === semId, sem);
  await page.click('.tabs a[href="#obras"]');
  await page.click('#dock [data-a="ingreso"]'); await page.waitForSelector('#f-obra-in');
  await page.type('#f-monto', '200000'); await page.click('#f-guardar');
  ok('Entró plata', await d1.ver('.cards', 'entregó $ 500.000') && await d1.ver('.cards', '370.000'), await d1.txt('.cards'));
  const obraDoc = await hasta(async () => { const o = await uno(base1 + 'obras/' + obraId); return o && o.tot && o.tot.cobrado === 500000 ? o : null; });
  ok('update mezcla por dentro: tot.cobrado cambia y lo demás queda', !!obraDoc && obraDoc.tot.n === 2 && obraDoc.tot.emp === 0 && obraDoc.tot.retiros === 0 && obraDoc.nombre === 'Obra Uno' && obraDoc.presupuesto === 1000000, obraDoc);
  const movs = await lista(base1 + 'obras/' + obraId + '/movimientos');
  ok('dos movimientos guardados', movs.length === 2 && movs.map(m => m.data.monto).sort().join() === '200000,300000' && movs.every(m => m.data.tipo === 'entrega'), movs.map(m => m.data));
  ok('empleados guardados', (await lista(base1 + 'empleados')).map(e => e.data.nombre).sort().join() === 'Ana,Beto');
  // update sobre algo que no existe: falla y no crea nada
  const upd = await page.evaluate(async () => { const db = await window.claude.use('db'); try { await db.doc('obras/no-existe').update({ tot: { cobrado: 1 } }); return 'ok'; } catch (e) { return 'error:' + e.code; } });
  ok('update de un documento que no existe falla y no lo crea', upd === 'error:not_found' && (await uno(base1 + 'obras/no-existe')) === null, upd);
  await page.screenshot({ path: path.join(SALIDA, 'h1-inicio.png'), fullPage: true });

  // ---------- C. Al volver a abrir sigue la sesión ----------
  await page.reload();
  ok('al recargar no pide clave y están los datos', await d1.ver('#view', 'Obra Uno') && await page.locator('.acceso').count() === 0, await d1.txt('.cards'));
  ok('el service worker quedó instalado', await hasta(() => page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return !!(r && r.active) && (await caches.keys()).some(k => k.startsWith('caja-')); }), 10000));
  const manif = await page.evaluate(async () => { const l = document.querySelector('link[rel="manifest"]'); const m = await (await fetch(l.href)).json(); const iconos = await Promise.all(m.icons.map(i => fetch(new URL(i.src, l.href)).then(r => r.status))); return { nombre: m.name, display: m.display, start: m.start_url, iconos }; });
  ok('manifiesto e íconos', manif.nombre === 'Caja de obras' && manif.display === 'standalone' && manif.iconos.every(s => s === 200), manif);
  const caras = await page.evaluate(async () => { await document.fonts.ready; return { caras: [...document.fonts].map(f => f.family.replace(/"/g, '') + ' ' + f.weight + ' ' + f.status), google: [...document.querySelectorAll('link')].some(l => /fonts\.g/.test(l.href)), cuerpo: getComputedStyle(document.body).fontFamily }; });
  ok('tipografías propias cargadas', caras.caras.some(c => /^Barlow 400 loaded/.test(c)) && caras.caras.some(c => /^Big Shoulders Display \d+ loaded/.test(c)) && !caras.caras.some(c => /error/.test(c)) && !caras.google, caras);

  // ---------- D. Otro aparato con la misma cuenta ve lo mismo, en vivo ----------
  const d2 = await mk('cel2', 'dark');
  await d2.page.goto(WEB); await d2.entrar('dueno@prueba.test', 'clave-uno-123');
  ok('segundo aparato: mismos datos', await d2.ver('#view', 'Obra Uno') && await d2.ver('.cards', 'entregó $ 500.000'), await d2.txt('#view'));
  await d2.page.click('.tabs a[href="#empleados"]');
  ok('segundo aparato: ve los días', await d2.ver('#as-' + obraId + ' .sub', '2½ días · $ 130.000'));
  await page.click('.tabs a[href="#empleados"]'); await page.waitForSelector('#as-' + obraId);
  await fila('Ana').locator('.dia[data-i="2"]').click();
  ok('un cambio en un aparato aparece en el otro sin recargar', await d2.ver('#as-' + obraId + ' .sub', '3½ días · $ 180.000', 10000), await d2.txt('#as-' + obraId + ' .sub'));
  await d2.page.screenshot({ path: path.join(SALIDA, 'h2-oscuro-empleados.png'), fullPage: true });

  // ---------- E. Otra cuenta no ve nada de esto ----------
  const d3 = await mk('otro');
  await d3.page.goto(WEB); await d3.entrar('otro@prueba.test', 'clave-dos-456');
  ok('otra cuenta arranca vacía', await d3.ver('#view', 'Todavía no hay obras'), await d3.txt('#view'));
  const ajeno = await fetch(FS + '/v1/projects/' + PROY + '/databases/(default)/documents/' + base1 + 'obras', { headers: { Authorization: 'Bearer ' + u2.idToken } });
  const propio = await fetch(FS + '/v1/projects/' + PROY + '/databases/(default)/documents/' + base2 + 'obras', { headers: { Authorization: 'Bearer ' + u2.idToken } });
  const sinSesion = await fetch(FS + '/v1/projects/' + PROY + '/databases/(default)/documents/' + base1 + 'obras');
  ok('las reglas no dejan leer datos ajenos ni sin sesión', ajeno.status === 403 && propio.status === 200 && sinSesion.status === 403, [ajeno.status, propio.status, sinSesion.status]);
  const escribeAjeno = await fetch(FS + '/v1/projects/' + PROY + '/databases/(default)/documents/' + base1 + 'obras/intruso', { method: 'PATCH', headers: { Authorization: 'Bearer ' + u2.idToken, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: { nombre: { stringValue: 'x' } } }) });
  ok('ni escribir en datos ajenos', escribeAjeno.status === 403 && (await uno(base1 + 'obras/intruso')) === null, escribeAjeno.status);

  // ---------- F. Bajar una copia ----------
  await page.click('.tabs a[href="#obras"]'); await page.waitForSelector('[data-a="copia"]');
  await page.click('[data-a="copia"]'); await page.waitForSelector('[data-a="copia-bajar"]');
  const hojaCopia = limpio(await page.locator('#hoja').innerText());
  ok('hoja de cuenta y copia', hojaCopia.includes('dueno@prueba.test') && hojaCopia.includes('Bajar una copia') && hojaCopia.includes('Cargar una copia') && hojaCopia.includes('Cerrar sesión'), hojaCopia);
  await page.waitForTimeout(400); await page.screenshot({ path: path.join(SALIDA, 'h3-cuenta.png') });
  const [bajada] = await Promise.all([page.waitForEvent('download', { timeout: 10000 }), page.click('[data-a="copia-bajar"]')]);
  const archivo = path.join(SALIDA, 'copia-bajada.json');
  await bajada.saveAs(archivo);
  const copia = JSON.parse(fs.readFileSync(archivo, 'utf8'));
  ok('la copia trae todo', /^caja-de-obras-copia-\d{4}-\d{2}-\d{2}\.json$/.test(bajada.suggestedFilename()) && copia.app === 'caja-de-obras' && copia.obras.length === 1 && copia.obras[0].id === obraId && copia.obras[0].movimientos.length === 2 && copia.obras[0].data.nombre === 'Obra Uno' && !('id' in copia.obras[0].data) && copia.empleados.length === 2 && copia.semanas.length === 1 && copia.semanas[0].id === semId, [bajada.suggestedFilename(), Object.keys(copia), copia.obras[0].data.tot]);
  await page.click('#hoja [data-a="cerrar"]');

  // ---------- G. Cargar esa copia en la otra cuenta ----------
  const p3 = d3.page;
  await p3.click('[data-a="copia"]'); await p3.waitForSelector('[data-a="copia-elegir"]');
  fs.writeFileSync(path.join(SALIDA, 'no-es-copia.json'), JSON.stringify({ hola: 1 }));
  await p3.setInputFiles('#f-archivo', path.join(SALIDA, 'no-es-copia.json'));
  ok('un archivo cualquiera no se acepta', await d3.ver('#f-error', 'no es una copia de Caja de obras'), await d3.txt('#f-error'));
  await p3.setInputFiles('#f-archivo', archivo);
  ok('muestra qué trae la copia', await d3.ver('#f-copia', '1 obra') && await d3.ver('#f-copia', '2 movimientos') && await d3.ver('#f-copia', '2 empleados') && await d3.ver('#f-copia', '1 semana'), await d3.txt('#f-copia'));
  await p3.waitForTimeout(300); await p3.screenshot({ path: path.join(SALIDA, 'h4-cargar-copia.png') });
  await p3.click('[data-a="copia-cargar"]');
  await p3.waitForSelector('#hoja', { state: 'detached', timeout: 20000 });
  ok('copia cargada: aparece todo en la otra cuenta', await d3.ver('#view', 'Obra Uno') && await d3.ver('.cards', 'entregó $ 500.000') && (await d3.toast()).includes('Copia cargada'), await d3.txt('.cards'));
  const o2 = await uno(base2 + 'obras/' + obraId), m2 = await lista(base2 + 'obras/' + obraId + '/movimientos'), e2 = await lista(base2 + 'empleados'), s2 = await uno(base2 + 'semanas/' + semId);
  ok('copia cargada: quedó igual en Firestore', !!o2 && o2.tot.cobrado === 500000 && m2.length === 2 && e2.length === 2 && !!s2 && JSON.stringify(s2) === JSON.stringify(await uno(base1 + 'semanas/' + semId)), [o2 && o2.tot, m2.length, e2.length]);
  await p3.click('.tabs a[href="#empleados"]');
  ok('copia cargada: los días y los jornales coinciden', await d3.ver('#as-' + obraId + ' .sub', '3½ días · $ 180.000'), await d3.txt('#as-' + obraId + ' .sub'));
  await d3.ctx.close();

  // ---------- H. Sin señal ----------
  await page.click('.tabs a[href="#empleados"]'); await page.waitForSelector('#as-' + obraId);
  await d1.ctx.setOffline(true);
  await fila('Beto').locator('.dia[data-i="3"]').click();
  ok('sin señal: el día se marca igual', await d1.ver('#as-' + obraId + ' .sub', '4½ días · $ 240.000'), await d1.txt('#as-' + obraId + ' .sub'));
  ok('sin señal: pastilla en el encabezado', await hasta(async () => (await page.locator('#nube-aviso').count()) === 1 && limpio(await page.locator('#nube-aviso').innerText()) === 'Sin conexión', 9000), await page.locator('#nube-aviso').innerText().catch(() => ''));
  ok('sin señal: explica que se sube después', await hasta(async () => (await page.locator('#nube-nota').count()) === 1 && limpio(await page.locator('#nube-nota').innerText()).includes('se sube solo cuando vuelva la señal'), 3000), await page.locator('#nube-nota').innerText().catch(() => ''));
  await page.screenshot({ path: path.join(SALIDA, 'h5a-sin-senal-nota.png') });
  const geo = await page.evaluate(() => { const r = e => { const b = e.getBoundingClientRect(); return { x: Math.round(b.left), y: Math.round(b.top), w: Math.round(b.width), h: Math.round(b.height), der: Math.round(b.right), abajo: Math.round(b.bottom) }; }; return { pastilla: r(document.getElementById('nube-aviso')), cab: r(document.getElementById('cab')), enc: r(document.querySelector('claude-header')), tabs: r(document.querySelector('.tabs')) }; });
  ok('la pastilla queda dentro del encabezado y no tapa la marca ni las pestañas', geo.pastilla.y >= geo.enc.y && geo.pastilla.abajo <= geo.enc.abajo && geo.pastilla.x >= geo.cab.der && geo.pastilla.der <= 390, geo);
  await fila('Beto').locator('.dia[data-i="4"]').click();
  ok('sin señal: un segundo cambio también queda', await d1.ver('#as-' + obraId + ' .sub', '5½ días · $ 300.000', 9000), await d1.txt('#as-' + obraId + ' .sub'));
  ok('sin señal: el segundo guardado ya no espera 4 segundos', await hasta(async () => (await d1.txt('#estado')) === 'Guardado', 1500, 100), await d1.txt('#estado'));
  await page.waitForTimeout(7500);   // la nota se va sola; la pastilla queda
  ok('la nota se va y la pastilla queda', await page.locator('#nube-nota').count() === 0 && await page.locator('#nube-aviso').count() === 1);
  await page.screenshot({ path: path.join(SALIDA, 'h5-sin-senal.png') });
  const antes = await uno(base1 + 'semanas/' + semId);
  ok('sin señal: todavía no llegó a la nube', Object.values(antes.dias).every(x => !x.d3 && !x.d4), antes.dias);
  await page.reload();
  ok('sin señal: la app abre igual y recuerda lo cargado', await d1.ver('#view', 'Quién trabajó en cada obra', 12000) && await d1.ver('#as-' + obraId + ' .sub', '5½ días · $ 300.000', 12000) && await page.locator('.acceso').count() === 0, await d1.txt('#view').catch(e => String(e)));
  await d1.ctx.setOffline(false);
  const despues = await hasta(async () => { const s = await uno(base1 + 'semanas/' + semId); return s && Object.values(s.dias).some(x => x.d3 === 1 && x.d4 === 1) ? s : null; }, 30000, 500);
  ok('al volver la señal, lo cargado sin conexión sube solo', !!despues, despues && despues.dias);
  ok('y llega al otro aparato', await d2.ver('#as-' + obraId + ' .sub', '5½ días · $ 300.000', 15000), await d2.txt('#as-' + obraId + ' .sub'));
  ok('el aviso se va', await hasta(async () => (await page.locator('#nube-aviso').count()) === 0, 15000));

  // ---------- I. Borrar una obra borra también lo de adentro ----------
  await page.click('.tabs a[href="#obras"]'); await page.waitForSelector('[data-a="menu-obra"]');
  await page.click('[data-a="menu-obra"]'); await page.waitForSelector('[data-a="pedir-borrar"]');
  await page.click('[data-a="pedir-borrar"]'); await page.click('[data-a="borrar-si"]');
  ok('obra borrada en la app', await d1.ver('#view', 'Cargá la primera con su presupuesto', 10000), await d1.txt('#view'));
  ok('obra borrada en Firestore, con sus movimientos', await hasta(async () => (await uno(base1 + 'obras/' + obraId)) === null && (await lista(base1 + 'obras/' + obraId + '/movimientos')).length === 0, 10000));
  ok('el otro aparato también lo ve', await (async () => { await d2.page.click('.tabs a[href="#obras"]'); return d2.ver('#view', 'Cargá la primera con su presupuesto', 10000); })(), await d2.txt('#view'));

  // ---------- J. Salir y recuperar la clave ----------
  await page.click('[data-a="copia"]'); await page.waitForSelector('[data-a="salir"]');
  await page.click('[data-a="salir"]');
  await page.waitForSelector('.acceso #a-correo', { timeout: 10000 });
  ok('al cerrar sesión vuelve a pedir la entrada y no muestra datos', !(limpio(await page.locator('#view').innerText()).includes('Ana')) && await page.locator('.acceso').isVisible());
  await page.click('#a-olvide');
  ok('olvidé mi clave sin correo', (await d1.txt('#a-error')).includes('Poné tu correo arriba'));
  await page.fill('#a-correo', 'dueno@prueba.test'); await page.click('#a-olvide');
  ok('olvidé mi clave: avisa del correo', await d1.ver('#a-info', 'te va a llegar un mensaje'), await d1.txt('#a-info'));
  const oob = await (await fetch(AUTH + '/emulator/v1/projects/' + PROY + '/oobCodes')).json();
  ok('olvidé mi clave: se pidió el correo de cambio', (oob.oobCodes || []).some(c => c.email === 'dueno@prueba.test' && c.requestType === 'PASSWORD_RESET'), (oob.oobCodes || []).map(c => [c.email, c.requestType]));
  await d1.ctx.close(); await d2.ctx.close();

  const esperado = e => /ERR_INTERNET_DISCONNECTED/.test(e) || /status of 400 \(Bad Request\)/.test(e) || /Could not reach Cloud Firestore backend/.test(e);
  const raros = errs.filter(e => !esperado(e));
  ok('sin errores fuera de los esperados (clave equivocada y cortes de red de la prueba)', raros.length === 0 && errs.filter(e => /400/.test(e)).length === 1, raros);
  console.log(out.join('\n'));
  console.log('errores raros:', JSON.stringify(raros, null, 1));
  await b.close(); s.cerrar();
})().catch(e => { console.log(out.join('\n')); console.error('ROTO', e); process.exit(1); });
