// Lo que comparten las pruebas: un servidor de archivos como GitHub Pages, el armado del sitio y la lectura de Firebase local.
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const AQUI = __dirname, REPO = path.join(__dirname, '..'), SALIDA = path.join(__dirname, '.salida');   // en .salida quedan los sitios armados y las capturas
fs.mkdirSync(SALIDA, { recursive: true });
const AUTH = 'http://127.0.0.1:9099', PROY = 'demo-caja';
const out = [];
const ok = (name, cond, extra) => out.push((cond ? 'OK   ' : 'FALLA ') + name + (extra !== undefined ? ' -> ' + JSON.stringify(extra).slice(0, 420) : ''));
const limpio = s => s.replace(/\s+/g, ' ').trim();
const espera = ms => new Promise(r => setTimeout(r, ms));
async function hasta(fn, ms = 8000, paso = 150) { const fin = Date.now() + ms; let v; for (;;) { try { v = await fn(); } catch (e) { v = false; } if (v) return v; if (Date.now() > fin) return v; await espera(paso); } }

function servidor(dir, puerto, prefijo = '') {   // prefijo: como GitHub Pages, que sirve el sitio en /nombre-del-repo/
  const estado = { demora: 0, falla: false, pedidos: [], crudos: [] };
  const tipos = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
  const srv = http.createServer(async (req, res) => {
    const u = new URL(req.url, 'http://x');
    let p = decodeURIComponent(u.pathname);
    estado.crudos.push(p);
    if (prefijo) {
      if (p === prefijo) { res.writeHead(301, { Location: prefijo + '/' }); res.end(); return; }
      if (!p.startsWith(prefijo + '/')) { res.writeHead(404); res.end('fuera del sitio'); return; }
      p = p.slice(prefijo.length);
    }
    if (p.endsWith('/')) p += 'index.html';
    const esPagina = p === '/index.html';
    estado.pedidos.push(p);
    if (esPagina && estado.demora) await espera(estado.demora);
    if (esPagina && estado.falla) { res.writeHead(500); res.end('caido'); return; }
    fs.readFile(path.join(dir, p), (e, buf) => {
      if (e) { res.writeHead(404); res.end('no'); return; }
      const etag = '"' + crypto.createHash('sha1').update(buf).digest('hex').slice(0, 16) + '"';
      const cab = { 'Content-Type': tipos[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'max-age=600', ETag: etag };   // como GitHub Pages
      if (req.headers['if-none-match'] === etag) { res.writeHead(304, cab); res.end(); return; }
      res.writeHead(200, cab); res.end(buf);
    });
  });
  return new Promise(r => srv.listen(puerto, '127.0.0.1', () => r({ estado, cerrar: () => srv.close() })));
}
function armar(dir, marca, config) {
  let pagina = path.join(REPO, 'index.html');
  if (marca) {
    let s = fs.readFileSync(pagina, 'utf8');
    if (s.split("'Cuenta y copia de seguridad'").length !== 2) throw new Error('marca');
    s = s.replace("'Cuenta y copia de seguridad'", "'Cuenta y copia de seguridad (" + marca + ")'");
    pagina = path.join(SALIDA, 'pagina-' + marca + '.html'); fs.writeFileSync(pagina, s);
  }
  execFileSync('node', ['aparte/construir.mjs'], { cwd: REPO, env: Object.assign({}, process.env, { CAJA_SALIDA: dir, CAJA_CONFIG: config || path.join(AQUI, 'config.prueba.js'), CAJA_PAGINA: pagina }), stdio: 'pipe' });
  return /<meta name="caja:version" content="([^"]*)">/.exec(fs.readFileSync(path.join(dir, 'index.html'), 'utf8'))[1];
}


const FS = 'http://127.0.0.1:8080';
const val = v => v == null ? null : 'stringValue' in v ? v.stringValue : 'integerValue' in v ? Number(v.integerValue) : 'doubleValue' in v ? v.doubleValue : 'booleanValue' in v ? v.booleanValue : 'nullValue' in v ? null
  : 'mapValue' in v ? campos(v.mapValue.fields) : 'arrayValue' in v ? (v.arrayValue.values || []).map(val) : v;
const campos = f => { const o = {}; for (const k in (f || {})) o[k] = val(f[k]); return o; };
const admin = { headers: { Authorization: 'Bearer owner' } };
async function lista(camino) { const r = await fetch(FS + '/v1/projects/' + PROY + '/databases/(default)/documents/' + camino + '?pageSize=300', admin); const j = await r.json(); return (j.documents || []).map(d => ({ id: d.name.split('/').pop(), data: campos(d.fields) })); }
async function uno(camino) { const r = await fetch(FS + '/v1/projects/' + PROY + '/databases/(default)/documents/' + camino, admin); if (r.status === 404) return null; return campos((await r.json()).fields); }

async function crearUsuario(email, password) { const r = await fetch(AUTH + '/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-clave', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password, returnSecureToken: true }) }); return r.json(); }

module.exports = { chromium, AQUI, REPO, SALIDA, AUTH, PROY, FS, out, ok, limpio, espera, hasta, servidor, armar, lista, uno, crearUsuario, path, fs };
