const tot0 = { cobrado: 0, emp: 0, mat: 0, otros: 0, retiros: 0, metros: 0, pct: 0, n: 0 };
const base = { cliente: '', detalle: '', moneda: 'ARS', unidad: 'm²', presupuesto: 0, metrosTotales: 0, precioMetro: 0, estado: 'activa', ejemplo: false, ejemploNum: false };
module.exports = [
  { path: 'obras/aguaribay', data: Object.assign({}, base, { nombre: 'Obra Aguaribay', modo: 'pct', creado: 3, tot: tot0 }) },
  { path: 'obras/cecropia', data: Object.assign({}, base, { nombre: 'Obra Cecropia', modo: 'pct', creado: 1, presupuesto: 12000000, cliente: 'Cecropia', detalle: 'Quincho con parrilla · 40 m²', tot: Object.assign({}, tot0, { cobrado: 3600000, n: 1 }) }) },
  { path: 'obras/cecropia/movimientos/m1', data: { tipo: 'entrega', categoria: '', monto: 3600000, fecha: '2026-12-15', concepto: 'Anticipo', creado: 5 } },
  { path: 'obras/ferreria', data: Object.assign({}, base, { nombre: 'Obra Ferreria', detalle: 'Galpón de acopio', modo: 'm', creado: 2, precioMetro: 25000, tot: tot0,
    rubros: [{ id: 'envolvente', nombre: 'Muros exteriores', unidad: 'm²', precio: 25000, total: 0 }, { id: 'tabiques', nombre: 'Tabiques', unidad: 'm²', precio: 25000, total: 0 }, { id: 'cielorraso', nombre: 'Cielorraso', unidad: 'm²', precio: 25000, total: 0 }] }) },
];
