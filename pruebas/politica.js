// (1) Con la configuración de verdad (sin emuladores): la política de seguridad de la página deja llegar a Google.
// (2) Con Firebase local: si las reglas no dan permiso, la app lo dice.
const { chromium, AQUI, REPO, SALIDA, AUTH, PROY, FS, out, ok, limpio, espera, hasta, servidor, armar, lista, uno, crearUsuario, path, fs } = require('./comun.js');
(async () => {
  const b = await chromium.launch(process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY, bypass: '127.0.0.1,localhost' } } : {});   // necesita salida a internet
  // ---------- 1 ----------
  const DIR = path.join(SALIDA, 'sitio4');
  armar(DIR, null, path.join(AQUI, 'config.falsa.js'));
  const html = fs.readFileSync(path.join(DIR, 'index.html'), 'utf8');
  const csp = /Content-Security-Policy" content="([^"]*)"/.exec(html)[1];
  ok('la versión de verdad no nombra a los emuladores', !/127\.0\.0\.1|localhost/.test(csp) && /connect-src 'self' https:\/\/\*\.googleapis\.com;/.test(csp), csp);
  const s = await servidor(DIR, 4177);
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage(); const cons = [];
  page.on('console', m => cons.push(m.type() + ': ' + m.text().slice(0, 260)));
  await page.addInitScript(() => { window.__csp = []; document.addEventListener('securitypolicyviolation', e => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI)); });
  await page.goto('http://127.0.0.1:4177/');
  await page.waitForSelector('#a-correo');
  await page.fill('#a-correo', 'nadie@prueba.test'); await page.fill('#a-clave', 'una-clave-cualquiera'); await page.click('#a-entrar');
  const dijo = await hasta(async () => { const t = limpio(await page.locator('#a-error').innerText()); return t || null; }, 20000);
  ok('el intento de entrar llega a Google (y Google rechaza la clave de prueba)', /clave de la configuración no es válida/.test(dijo || ''), dijo);
  const pruebas = await page.evaluate(async () => {
    const r = {};
    for (const u of ['https://firestore.googleapis.com/', 'https://securetoken.googleapis.com/', 'https://identitytoolkit.googleapis.com/', 'https://example.com/']) {
      try { await fetch(u, { mode: 'no-cors' }); r[u] = 'llegó'; } catch (e) { r[u] = 'falló'; }
    }
    await new Promise(x => { const i = new Image(); i.onload = i.onerror = x; i.src = 'https://www.google.com/images/cleardot.gif'; });
    await new Promise(x => { const i = new Image(); i.onload = i.onerror = x; i.src = 'https://example.com/x.gif'; });
    return { r, csp: window.__csp };
  });
  const bloq = pruebas.csp.join(' | ');
  ok('la política deja pasar Firestore, las sesiones y la entrada', !/googleapis/.test(bloq) && pruebas.r['https://firestore.googleapis.com/'] === 'llegó' && pruebas.r['https://securetoken.googleapis.com/'] === 'llegó', pruebas);
  ok('y la imagen con la que Firestore prueba la conexión', !/cleardot/.test(bloq), bloq);
  ok('pero no deja salir a otros sitios', /connect-src https:\/\/example\.com/.test(bloq) && /img-src https:\/\/example\.com/.test(bloq) && pruebas.r['https://example.com/'] === 'falló', bloq);
  ok('sin avisos de la política por lo propio', !cons.some(c => /Content Security Policy/i.test(c) && !/example\.com/.test(c)), cons.filter(c => /Content Security Policy/i.test(c)));
  await ctx.close(); s.cerrar();

  // ---------- 2 ----------
  const reglas = fs.readFileSync(path.join(REPO, 'aparte', 'firestore.rules'), 'utf8');
  const poner = async texto => (await fetch(FS + '/emulator/v1/projects/' + PROY + ':securityRules', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rules: { files: [{ name: 'firestore.rules', content: texto }] } }) })).status;
  try {
    const st = await poner("rules_version = '2';\nservice cloud.firestore { match /databases/{database}/documents { match /{document=**} { allow read, write: if false; } } }");
    await fetch(AUTH + '/emulator/v1/projects/' + PROY + '/accounts', { method: 'DELETE' });
    await fetch(AUTH + '/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-clave', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'dueno@prueba.test', password: 'clave-uno-123', returnSecureToken: true }) });
    const DIR5 = path.join(SALIDA, 'sitio5'); armar(DIR5, null);
    const s5 = await servidor(DIR5, 4178);
    const c5 = await b.newContext({ viewport: { width: 390, height: 844 } });
    const p5 = await c5.newPage();
    await p5.goto('http://127.0.0.1:4178/');
    await p5.waitForSelector('#a-correo'); await p5.fill('#a-correo', 'dueno@prueba.test'); await p5.fill('#a-clave', 'clave-uno-123'); await p5.click('#a-entrar');
    ok('reglas sin publicar: la app dice que la base no dio permiso', st === 200 && await hasta(async () => await p5.locator('#nube-nota').count() === 1 && /no dio permiso/.test(await p5.locator('#nube-nota').innerText()), 15000), [st, await p5.locator('#nube-nota').innerText().catch(() => ''), limpio(await p5.locator('#view').innerText())]);
    await p5.screenshot({ path: path.join(SALIDA, 'j1-sin-permiso.png') });
    await c5.close(); s5.cerrar();
  } finally { ok('reglas buenas repuestas', await poner(reglas) === 200); }
  console.log(out.join('\n'));
  await b.close();
})().catch(e => { console.log(out.join('\n')); console.error('ROTO', e); process.exit(1); });
