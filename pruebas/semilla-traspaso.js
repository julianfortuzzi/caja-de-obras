// Datos inventados con la misma forma que guarda la app: tres obras (una por avance con una entrega, una por metro
// con rubros y una carga cobrada, y una terminada), cuatro empleados (uno dado de baja) y la semana pasada con
// días, la obra de cada día, jornales y pagos (uno anulado).
const tot = x => Object.assign({ cobrado: 0, emp: 0, mat: 0, otros: 0, retiros: 0, metros: 0, hecho: 0, pct: 0, n: 0 }, x);

// el lunes de la semana pasada, con la hora de Argentina (la misma que usa la prueba en el navegador)
const ahora = new Date(Date.now() - 3 * 3600 * 1000);
const lunes = new Date(Date.UTC(ahora.getUTCFullYear(), ahora.getUTCMonth(), ahora.getUTCDate() - ((ahora.getUTCDay() + 6) % 7) - 7));
const dia = n => new Date(lunes.getTime() + n * 86400000).toISOString().slice(0, 10);
const semana = dia(0);

module.exports = [
  { path: 'obras/quincho', data: { nombre: 'Obra Quincho', cliente: 'Familia Robles', detalle: 'Quincho con parrilla · 40 m²', moneda: 'ARS', modo: 'pct', presupuesto: 9600000, estado: 'activa', creado: 1790000000000, tot: tot({ cobrado: 2880000, n: 1 }) } },
  { path: 'obras/quincho/movimientos/m1', data: { tipo: 'entrega', categoria: '', monto: 2880000, fecha: dia(-3), concepto: 'Anticipo 30 %', creado: 1790000100000 } },
  { path: 'obras/galpon', data: { nombre: 'Obra Galpón', cliente: '', detalle: 'Locales', moneda: 'ARS', modo: 'm', unidad: 'm²', presupuesto: 0, metrosTotales: 0, precioMetro: 25000, estado: 'activa', creado: 1790000200000,
    rubros: [{ id: 'muros', nombre: 'Muros exteriores', unidad: 'm²', precio: 25000, total: 0 }, { id: 'tabiques', nombre: 'Tabiques', unidad: 'm²', precio: 25000, total: 0 }, { id: 'cielorraso', nombre: 'Cielorraso', unidad: 'm²', precio: 25000, total: 0 }],
    tot: tot({ cobrado: 600000, hecho: 600000, metros: 24 }) } },
  { path: 'obras/galpon/avances/a1', data: { fecha: dia(3), metros: 24, rubro: 'muros', nota: '', creado: 1790000300000, pagado: true, cobro: 600000 } },
  { path: 'obras/puertas', data: { nombre: 'Puertas', cliente: 'Olmos', detalle: 'Colocación de puertas', moneda: 'ARS', modo: 'pct', presupuesto: 420000, estado: 'activa', creado: 1790000400000, tot: tot({ pct: 100 }) } },
  { path: 'obras/puertas/avances/a1', data: { fecha: dia(6), nota: '', creado: 1790000500000, pct: 100 } },
  { path: 'empleados/e1', data: { nombre: 'Calden', jornal: 45000, obra: '', baja: false, creado: 1 } },
  { path: 'empleados/e2', data: { nombre: 'Nogal', jornal: 55000, obra: '', baja: false, creado: 2 } },
  { path: 'empleados/e3', data: { nombre: 'Olmo', jornal: 35000, obra: '', baja: true, creado: 3 } },
  { path: 'empleados/e4', data: { nombre: 'Ceibo', jornal: 120000, obra: '', baja: false, creado: 4 } },
  { path: 'semanas/' + semana, data: { desde: semana,
    dias: { e1: { d0: 1, d1: 0.5, d3: 1 }, e2: { d0: 1, d3: 1 }, e3: { d3: 1, d4: 0 }, e4: { d5: 1 } },
    donde: { e1: { d0: 'quincho', d1: 'galpon', d3: 'puertas' }, e2: { d0: 'quincho', d3: 'puertas' }, e3: { d3: 'puertas', d4: 'puertas' }, e4: { d5: 'puertas' } },
    jornal: { e1: 45000, e2: 55000, e3: 35000, e4: 120000 },
    pagos: { p1: { emp: 'e2', monto: 110000, fecha: dia(6), creado: 10 }, p2: { emp: 'e4', monto: 120000, fecha: dia(5), creado: 11 }, p3: { emp: 'e1', monto: 50000, fecha: dia(6), creado: 12, borrado: true } } } },
];
