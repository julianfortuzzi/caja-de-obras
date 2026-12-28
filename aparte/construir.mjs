#!/usr/bin/env node
/* Arma el sitio de la app instalable a partir de app.html, que es la misma app que corre dentro de Claude.
   Uso: npm run construir

   El sitio queda en la raíz del repositorio, que es lo que publica GitHub Pages: index.html, nube.js, config.js,
   sw.js, manifest.webmanifest, fuentes/ e iconos/. Esos archivos salen de acá: no se editan a mano.

   Qué cambia respecto de app.html:
   - se le agrega nube.js (entrada con correo y clave + datos en Firestore) y config.js;
   - las tipografías se sirven desde acá en vez de Google Fonts;
   - se suman el manifiesto, los íconos y el service worker para poder instalarla en el teléfono. */
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = dirname(fileURLToPath(import.meta.url)), raiz = resolve(aqui, '..');
const salida = resolve(process.env.CAJA_SALIDA || raiz);                              // las pruebas lo arman en otra carpeta
const archivoConfig = resolve(process.env.CAJA_CONFIG || join(aqui, 'config.js'));
const archivoPagina = resolve(process.env.CAJA_PAGINA || join(raiz, 'app.html'));     // solo las pruebas usan otra
const GENERADO = ['index.html', 'nube.js', 'config.js', 'sw.js', 'manifest.webmanifest', '.nojekyll', 'fuentes', 'iconos'];
const huella = b => createHash('sha256').update(b).digest('hex').slice(0, 10);
function cambiar(texto, patron, nuevo, que) {
  const n = typeof patron === 'string' ? texto.split(patron).length - 1 : (texto.match(new RegExp(patron.source, patron.flags.includes('g') ? patron.flags : patron.flags + 'g')) || []).length;
  if (n !== 1) throw new Error('construir: esperaba encontrar una vez "' + que + '" en la página y aparece ' + n + ' veces');
  return texto.replace(patron, () => nuevo);
}

// Se borra solo lo que este programa genera: en la raíz del repositorio el sitio convive con sus fuentes.
if (GENERADO.some(f => [archivoPagina, archivoConfig].includes(resolve(salida, f)))) throw new Error('construir: la página y la configuración de origen no pueden ser archivos del sitio armado');
mkdirSync(salida, { recursive: true });
for (const f of GENERADO) rmSync(join(salida, f), { recursive: true, force: true });

/* 1. La conexión con Firebase, en un solo archivo */
await build({
  entryPoints: [join(aqui, 'nube.src.js')], outfile: join(salida, 'nube.js'),
  bundle: true, minify: true, format: 'iife', target: ['es2020'], legalComments: 'none', logLevel: 'warning',
});

/* 2. Archivos que van tal cual */
const config = readFileSync(archivoConfig, 'utf8');
writeFileSync(join(salida, 'config.js'), config);
// de esas carpetas van solo las tipografías (con su licencia) y los íconos, no los programas que los traen o dibujan
const soloPublicables = origen => !/\.(mjs|cjs|js)$/.test(origen);
cpSync(join(aqui, 'fuentes'), join(salida, 'fuentes'), { recursive: true, filter: soloPublicables });
cpSync(join(aqui, 'iconos'), join(salida, 'iconos'), { recursive: true, filter: soloPublicables });
cpSync(join(aqui, 'manifest.webmanifest'), join(salida, 'manifest.webmanifest'));
writeFileSync(join(salida, '.nojekyll'), '');

const v = {
  nube: huella(readFileSync(join(salida, 'nube.js'))),
  config: huella(config),
  fuentes: huella(readFileSync(join(salida, 'fuentes', 'fuentes.css'))),
  manifiesto: huella(readFileSync(join(salida, 'manifest.webmanifest'))),
};

/* 3. La página */
let html = readFileSync(archivoPagina, 'utf8');
const guiones = html.match(/<script>([\s\S]*?)<\/script>/g) || [];
if (guiones.length !== 1 || /<script\s/.test(html)) throw new Error('construir: la página tiene que tener un solo <script> y sin atributos');
const codigo = /<script>([\s\S]*?)<\/script>/.exec(html)[1];
const sello = createHash('sha256').update(codigo, 'utf8').digest('base64');
const enPrueba = /emuladores\s*:/.test(config);   // la configuración de las pruebas apunta a Firebase local
const csp = "default-src 'self'; script-src 'self' 'sha256-" + sello + "'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://www.google.com/images/cleardot.gif; font-src 'self'; " +
  "connect-src 'self' https://*.googleapis.com" + (enPrueba ? ' http://127.0.0.1:9099 http://127.0.0.1:8080' : '') + "; manifest-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none'";

html = cambiar(html, '<meta charset="utf-8">', '<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="' + csp + '">', 'charset');
html = cambiar(html, /<meta name="claude:search" content="[^"]*">\n/, '<meta name="description" content="La plata de cada obra, la mano de obra y cuánto pagarle a cada empleado.">\n', 'la descripción');
html = cambiar(html, /<link rel="preconnect" href="https:\/\/fonts\.gstatic\.com" crossorigin>\n/, '', 'el preconnect de las tipografías');
html = cambiar(html, /<link href="https:\/\/fonts\.googleapis\.com\/css2\?[^"]*" rel="stylesheet">\n/, '<link rel="stylesheet" href="fuentes/fuentes.css?v=' + v.fuentes + '">\n', 'las tipografías');
html = cambiar(html, '<title>Caja de obras</title>\n', '<title>Caja de obras</title>\n' +
  '<link rel="manifest" href="manifest.webmanifest?v=' + v.manifiesto + '">\n' +
  '<meta name="theme-color" content="#E6E9E7" media="(prefers-color-scheme: light)">\n' +
  '<meta name="theme-color" content="#0C1422" media="(prefers-color-scheme: dark)">\n' +
  '<meta name="mobile-web-app-capable" content="yes">\n' +
  '<meta name="apple-mobile-web-app-capable" content="yes">\n' +
  '<meta name="apple-mobile-web-app-title" content="Caja de obras">\n' +
  '<meta name="apple-mobile-web-app-status-bar-style" content="default">\n' +
  '<meta name="format-detection" content="telephone=no">\n' +
  '<link rel="icon" type="image/png" sizes="192x192" href="iconos/icono-192.png">\n' +
  '<link rel="apple-touch-icon" href="iconos/apple-touch-icon.png">\n', 'el título');
html = cambiar(html, '<script>', '<script src="config.js?v=' + v.config + '"></script>\n<script src="nube.js?v=' + v.nube + '"></script>\n<script>', 'el <script> de la app');
if (/fonts\.googleapis\.com|fonts\.gstatic\.com/.test(html)) throw new Error('construir: quedó una referencia a Google Fonts');
// la versión de la página: con ella la app abierta se da cuenta de que hay una más nueva
const vPagina = huella(html + JSON.stringify(v));
html = cambiar(html, '<meta name="viewport"', '<meta name="caja:version" content="' + vPagina + '">\n<meta name="viewport"', 'el viewport');
writeFileSync(join(salida, 'index.html'), html);

/* 4. El service worker, con la lista de lo que guarda en el teléfono */
const archivos = ['./', 'manifest.webmanifest?v=' + v.manifiesto, 'config.js?v=' + v.config, 'nube.js?v=' + v.nube, 'fuentes/fuentes.css?v=' + v.fuentes]
  .concat(readdirSync(join(salida, 'fuentes')).filter(f => f.endsWith('.woff2')).sort().map(f => 'fuentes/' + f))
  .concat(readdirSync(join(salida, 'iconos')).filter(f => f.endsWith('.png')).sort().map(f => 'iconos/' + f));
const version = huella(html + JSON.stringify(v) + archivos.join('|') + readFileSync(join(aqui, 'sw.src.js'), 'utf8'));
let sw = readFileSync(join(aqui, 'sw.src.js'), 'utf8');
sw = sw.replace("'__VERSION__'", JSON.stringify(version)).replace('__ARCHIVOS__', JSON.stringify(archivos));
if (/__VERSION__|__ARCHIVOS__/.test(sw)) throw new Error('construir: sw.src.js no quedó completo');
writeFileSync(join(salida, 'sw.js'), sw);

const kb = f => (readFileSync(join(salida, f)).length / 1024).toFixed(0) + ' KB';
console.log('Listo: ' + salida + ' (versión ' + version + (enPrueba ? ', de prueba' : '') + ')');
console.log('  index.html ' + kb('index.html') + ' · nube.js ' + kb('nube.js') + ' · sw.js ' + kb('sw.js'));
