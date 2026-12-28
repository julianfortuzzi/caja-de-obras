#!/usr/bin/env node
/* Baja de Google Fonts las tipografías de la app (el recorte "latin", que alcanza para el castellano).
   Ya están en esta carpeta; esto queda para saber de dónde salieron y poder bajarlas de nuevo.
   Uso: node aparte/fuentes/traer.mjs */
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = dirname(fileURLToPath(import.meta.url));
const ARCHIVOS = {
  'barlow-400.woff2': 'https://fonts.gstatic.com/s/barlow/v13/7cHpv4kjgoGqM7E_DMs5.woff2',
  'barlow-500.woff2': 'https://fonts.gstatic.com/s/barlow/v13/7cHqv4kjgoGqM7E3_-gs51os.woff2',
  'barlow-600.woff2': 'https://fonts.gstatic.com/s/barlow/v13/7cHqv4kjgoGqM7E30-8s51os.woff2',
  'barlow-700.woff2': 'https://fonts.gstatic.com/s/barlow/v13/7cHqv4kjgoGqM7E3t-4s51os.woff2',
  'big-shoulders-display.woff2': 'https://fonts.gstatic.com/s/bigshouldersdisplay/v24/fC1_PZJEZG-e9gHhdI4-NBbfd2ys3SjJCx1czNDu.woff2',   // variable: sirve para 700, 800 y 900
};
// la licencia de cada una (SIL Open Font License), que tiene que acompañarlas
const LICENCIAS = {
  'OFL-barlow.txt': 'https://raw.githubusercontent.com/google/fonts/main/ofl/barlow/OFL.txt',
  'OFL-bigshouldersdisplay.txt': 'https://raw.githubusercontent.com/google/fonts/main/ofl/bigshouldersdisplay/OFL.txt',
};
for (const [nombre, url] of Object.entries(Object.assign({}, ARCHIVOS, LICENCIAS))) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(nombre + ': ' + r.status);
  const datos = Buffer.from(await r.arrayBuffer());
  const esFuente = nombre.endsWith('.woff2');
  if (esFuente && datos.subarray(0, 4).toString('latin1') !== 'wOF2') throw new Error(nombre + ': no es una tipografía woff2');
  if (!esFuente && !/SIL Open Font License/.test(datos.toString('utf8'))) throw new Error(nombre + ': no es la licencia');
  writeFileSync(join(aqui, nombre), datos);
  console.log(nombre, datos.length, 'bytes');
}
