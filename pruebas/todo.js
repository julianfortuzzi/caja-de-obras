// Corre todas las pruebas, una atrás de otra, y dice cuántas comprobaciones pasaron. Uso: npm run probar
const { spawnSync } = require('child_process');
const path = require('path');
const PRUEBAS = [
  ['app.js', 'La app en sí, con la base simulada', false],
  ['aparte.js', 'La app aparte de punta a punta', true],
  ['versiones.js', 'Instalada: versiones nuevas, internet lenta o caída', true],
  ['subcarpeta.js', 'Servida en una subcarpeta, como en GitHub Pages', true],
  ['traspaso.js', 'Traspaso de datos con la copia de seguridad', true],
  ['politica.js', 'Política de seguridad de la página (necesita internet)', true],
];
(async () => {
  let hayFirebase = true;
  try { await fetch('http://127.0.0.1:8080/'); await fetch('http://127.0.0.1:9099/'); } catch (_) { hayFirebase = false; }
  if (!hayFirebase) console.log('Firebase local no está andando (npm run emuladores, en otra terminal): se saltean las pruebas que lo usan.\n');
  let mal = 0;
  for (const [archivo, titulo, usaFirebase] of PRUEBAS) {
    if (usaFirebase && !hayFirebase) { console.log('SALTEADA  ' + titulo); continue; }
    const r = spawnSync('node', [path.join(__dirname, archivo)], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    const lineas = (r.stdout || '').split('\n');
    const bien = lineas.filter(l => l.startsWith('OK')).length, fallas = lineas.filter(l => l.startsWith('FALLA'));
    const roto = r.status !== 0;
    console.log((fallas.length || roto ? 'MAL ' : 'BIEN') + '  ' + titulo + ': ' + bien + ' bien, ' + fallas.length + ' mal' + (roto ? ' (se cortó)' : ''));
    for (const f of fallas) console.log('      ' + f.slice(0, 300));
    if (roto) console.log('      ' + String(r.stderr || '').split('\n').slice(0, 6).join('\n      '));
    if (fallas.length || roto) mal++;
  }
  process.exit(mal ? 1 : 0);
})();
