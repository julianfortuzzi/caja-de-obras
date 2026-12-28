/* Dibuja los íconos de la app (signo de pesos sobre una cinta métrica) en los tamaños que piden los teléfonos.
   Uso: node aparte/iconos/dibujar.cjs   (necesita Playwright con Chromium) */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const FUENTE = 'data:font/woff2;base64,' + fs.readFileSync(path.join(__dirname, '..', 'fuentes', 'big-shoulders-display.woff2')).toString('base64');
const CSS = `@font-face{font-family:BSD;font-weight:900;src:url(${FUENTE}) format('woff2')}`;
// Dibujo en una grilla de 512: el signo de pesos arriba y la cinta métrica abajo, centrados.
function svg(escala, m) {
  const alto = 222, tam = 300 * alto / (m.sube + m.baja), arriba = 97;       // el signo ocupa de y=97 a y=319
  const base = arriba + m.sube * tam / 300;
  const ticks = [];
  for (let i = 0; i <= 16; i++) { const x = 104 + i * 19, largo = i % 4 === 0 ? 30 : 16; ticks.push(`<rect x="${x - 2.5}" y="343" width="5" height="${largo}" fill="#1C1600"/>`); }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="100%" height="100%">
  <rect width="512" height="512" fill="#14213A"/>
  <g transform="translate(256 256) scale(${escala}) translate(-256 -256)">
    <text x="256" y="${base.toFixed(1)}" text-anchor="middle" font-family="BSD" font-weight="900" font-size="${tam.toFixed(1)}" fill="#F4F6F3">$</text>
    <rect x="92" y="343" width="328" height="72" rx="12" fill="#F4B400"/>
    ${ticks.join('')}
  </g></svg>`;
}
(async () => {
  const b = await chromium.launch();
  const medir = await (async () => {
    const ctx = await b.newContext(); const page = await ctx.newPage();
    await page.setContent(`<style>${CSS}</style><body>x</body>`);
    await page.evaluate(() => document.fonts.load('900 300px BSD', '$'));
    const m = await page.evaluate(() => { const c = document.createElement('canvas').getContext('2d'); c.font = '900 300px BSD'; const t = c.measureText('$'); return { sube: t.actualBoundingBoxAscent, baja: t.actualBoundingBoxDescent, ancho: t.width }; });
    await ctx.close(); return m;
  })();
  console.log('medidas', medir);
  const salidas = [['icono-192.png', 192, 1.1], ['icono-512.png', 512, 1.1], ['icono-maskable-512.png', 512, 0.86], ['apple-touch-icon.png', 180, 1.1]];
  for (const [nombre, lado, escala] of salidas) {
    const ctx = await b.newContext({ viewport: { width: lado, height: lado }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    await page.setContent(`<!DOCTYPE html><html><head><style>${CSS}html,body{margin:0;width:${lado}px;height:${lado}px;overflow:hidden;background:#14213A}svg{display:block}</style></head><body>${svg(escala, medir)}</body></html>`);
    await page.evaluate(() => document.fonts.load('900 300px BSD', '$'));
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(__dirname, nombre), clip: { x: 0, y: 0, width: lado, height: lado } });
    await ctx.close();
  }
  await b.close();
})();
