import test from 'node:test';
import assert from 'node:assert/strict';
import { estadoPlanes, resumenMantenimiento } from './mantenimiento.js';
import { efecto, estadoStock, resumenInventario, stockPorProducto } from './inventario.js';
import { esCompleta, estaAtrasada, resumenDistribucion } from './distribucion.js';
import { cumplimientoServicios, estaVencida, fechaLimiteDefecto, resumenSolicitudes } from './solicitudes.js';
import { METAS_INICIALES, PONDERACIONES_INICIALES, combinarMetas, cumplimientoAreas, cumplimientoKpi, icgl, semaforo } from './indicadores.js';
import { armarResumen, costoOperativoPeriodo } from './resumen.js';
import { calcularAlertas } from './alertas.js';
import { registroCargas, variacionConsumo } from './combustible.js';
import { periodoMes, periodoTrimestre } from './util.js';

const P = periodoMes('2026-12');
const HOY = '2026-12-20';

// ---------- Mantenimiento ----------
const mants = [
  { id: 'm1', tipo: 'Preventivo', estado: 'Finalizado', fechaSolicitud: '2026-12-01', fechaProgramada: '2026-12-05', fechaInicio: '2026-12-05', fechaFin: '2026-12-05', costo: 10000, planId: 'p1' },
  { id: 'm2', tipo: 'Preventivo', estado: 'Programado', fechaSolicitud: '2026-12-01', fechaProgramada: '2026-12-10', costo: null },
  { id: 'm3', tipo: 'Preventivo', estado: 'Programado', fechaSolicitud: '2026-12-01', fechaProgramada: '2026-12-28' },
  { id: 'm4', tipo: 'Correctivo', sistema: 'Frenos', estado: 'Finalizado', fechaSolicitud: '2026-12-02', fechaInicio: '2026-12-03', fechaFin: '2026-12-06', costo: 50000 },
  { id: 'm5', tipo: 'Correctivo', sistema: 'Frenos', estado: 'Finalizado', fechaSolicitud: '2026-12-15', fechaInicio: '2026-12-15', fechaFin: '2026-12-15', costo: 20000 },
  { id: 'm6', tipo: 'Correctivo', sistema: 'Motor', estado: 'Finalizado', fechaSolicitud: '2026-12-16', fechaInicio: '2026-12-16', fechaFin: '2026-12-17', costo: 5000, anulada: true },
];

test('mantenimiento: cumplimiento preventivo solo cuenta los vencidos', () => {
  const r = resumenMantenimiento(mants, P, HOY);
  assert.equal(r.preventivos, 3);
  assert.equal(r.preventivosVencidos, 2); // m1 finalizado y m2 vencido; m3 es a futuro
  assert.equal(r.cumplimientoPreventivo, 50);
});

test('mantenimiento: costo total, tiempo de reparación y reincidencia', () => {
  const r = resumenMantenimiento(mants, P, HOY);
  assert.equal(r.costoTotal, 80000); // 10.000 + 50.000 + 20.000; el anulado no cuenta
  assert.equal(r.correctivos, 2);
  assert.equal(r.tiempoReparacionDias, 1.5); // 3 días y 0 días
  assert.equal(r.reincidencia, 50); // m5 repite Frenos dentro de 30 días de m4
});

test('mantenimiento: sin registros todo es sin dato, no cero', () => {
  const r = resumenMantenimiento([], P, HOY);
  assert.equal(r.costoTotal, null);
  assert.equal(r.cumplimientoPreventivo, null);
  assert.equal(r.tiempoReparacionDias, null);
  assert.equal(r.reincidencia, null);
});

test('planes preventivos: vence según la última realización', () => {
  const planes = [{ id: 'p1', descripcion: 'Aceite', intervaloDias: 30, fechaInicio: '2026-11-01' }, { id: 'p2', descripcion: 'Frenos', intervaloDias: 10, fechaInicio: '2026-12-01' }];
  const r = estadoPlanes(planes, mants, HOY);
  assert.equal(r[0].ultima, '2026-12-05');
  assert.equal(r[0].vence, '2027-01-04');
  assert.equal(r[0].estado, 'Al día');
  assert.equal(r[1].vence, '2026-12-11');
  assert.equal(r[1].estado, 'Vencido');
});

// ---------- Inventario ----------
const productos = [
  { id: 'a', codigo: 'A1', nombre: 'Aceite', minimo: 5, maximo: 50, precio: 100 },
  { id: 'b', codigo: 'B1', nombre: 'Filtro', minimo: 2, maximo: 10 },
];
const movs = [
  { productoId: 'a', tipo: 'Entrada', cantidad: 20, fecha: '2026-11-20' },
  { productoId: 'a', tipo: 'Salida', cantidad: 8, fecha: '2026-12-05' },
  { productoId: 'a', tipo: 'Ajuste', cantidad: -2, fecha: '2026-12-06' },
  { productoId: 'a', tipo: 'Transferencia', cantidad: 5, fecha: '2026-12-07' },
  { productoId: 'a', tipo: 'Salida', cantidad: 99, fecha: '2026-12-08', anulada: true },
  { productoId: 'b', tipo: 'Reposición', cantidad: 1, fecha: '2026-12-09', fechaPedido: '2026-12-01' },
];

test('inventario: el stock se calcula desde los movimientos', () => {
  const s = stockPorProducto(movs);
  assert.equal(s.get('a'), 10); // 20 − 8 − 2; la transferencia no cambia y la anulada no cuenta
  assert.equal(s.get('b'), 1);
  assert.equal(stockPorProducto(movs, '2026-12-05').get('a'), 12);
  assert.equal(efecto({ tipo: 'Transferencia', cantidad: 5 }), 0);
});

test('inventario: estado del stock', () => {
  assert.equal(estadoStock(productos[0], 0), 'Agotado');
  assert.equal(estadoStock(productos[0], 3), 'Bajo el mínimo');
  assert.equal(estadoStock(productos[0], 60), 'Sobre el máximo');
  assert.equal(estadoStock(productos[0], 10), 'Normal');
});

test('inventario: resumen, valor, rotación, reposición y exactitud', () => {
  const conteos = [{ fecha: '2026-12-10', items: [{ sistema: 10, contado: 10 }, { sistema: 1, contado: 0 }] }];
  const r = resumenInventario({ productos, movimientos: movs, conteos }, P);
  assert.equal(r.valorTotal, 1000); // solo el producto con precio: 10 × 100
  assert.equal(r.productosSinPrecio, 1);
  assert.equal(r.criticos, 1); // Filtro: 1 < mínimo 2
  assert.equal(r.tiempoReposicionDias, 8);
  assert.equal(r.exactitud, 50);
  assert.equal(r.rotacion, 0.52); // salidas 8 ÷ stock promedio (20 + 11) / 2 = 15,5
});

test('inventario: sin conteos, exactitud sin dato; sin productos, valor sin dato', () => {
  const r = resumenInventario({ productos: [], movimientos: [], conteos: [] }, P);
  assert.equal(r.exactitud, null);
  assert.equal(r.valorTotal, null);
  assert.equal(r.rotacion, null);
});

// ---------- Distribución ----------
const dists = [
  { id: 'd1', estado: 'Entregada', fechaSolicitud: '2026-12-01', fechaComprometida: '2026-12-05', fechaEntrega: '2026-12-04', items: [{ solicitada: 5, entregada: 5 }] },
  { id: 'd2', estado: 'Entregada', fechaSolicitud: '2026-12-02', fechaComprometida: '2026-12-05', fechaEntrega: '2026-12-08', items: [{ solicitada: 5, entregada: 3 }] },
  { id: 'd3', estado: 'Pendiente', fechaSolicitud: '2026-12-03', fechaComprometida: '2026-12-10', items: [{ solicitada: 1, entregada: 0 }] },
  { id: 'd4', estado: 'Cancelada', fechaSolicitud: '2026-12-03', fechaComprometida: '2026-12-10', items: [] },
  { id: 'd5', estado: 'Entregada', fechaSolicitud: '2026-12-03', fechaComprometida: '2026-12-10', fechaEntrega: '2026-12-09', items: [{ solicitada: 1, entregada: 1 }], anulada: true },
];

test('distribución: entregas a tiempo, completas y atrasadas', () => {
  const r = resumenDistribucion(dists, P, HOY);
  assert.equal(r.cantidad, 3); // sin la cancelada ni la anulada
  assert.equal(r.entregadas, 2);
  assert.equal(r.aTiempo, 50);
  assert.equal(r.completas, 50);
  assert.equal(r.materiales, 8);
  assert.equal(r.tiempoPromedioDias, 4.5); // 3 y 6 días
  assert.equal(r.atrasadas, 1);
  assert.equal(esCompleta(dists[1]), false);
  assert.equal(estaAtrasada(dists[2], HOY), true);
});

test('distribución: sin entregas, indicadores sin dato', () => {
  const r = resumenDistribucion([dists[2]], P, '2026-12-01');
  assert.equal(r.aTiempo, null);
  assert.equal(r.completas, null);
  assert.equal(r.materiales, null);
});

// ---------- Solicitudes ----------
const sols = [
  { id: 's1', estado: 'Resuelta', tipo: 'Servicio de transporte', fechaRecepcion: '2026-12-01', fechaPrimeraRespuesta: '2026-12-02', fechaLimite: '2026-12-05' },
  { id: 's2', estado: 'En proceso', tipo: 'Servicio de transporte', fechaRecepcion: '2026-12-03', fechaPrimeraRespuesta: '2026-12-06', fechaLimite: '2026-12-10', numero: 2, dependencia: 'Obras' },
  { id: 's3', estado: 'Rechazada', tipo: 'Otro', fechaRecepcion: '2026-12-04', fechaLimite: '2026-12-01' },
  { id: 's4', estado: 'Recibida', tipo: 'Otro', fechaRecepcion: '2026-12-04', fechaLimite: '2026-12-30', anulada: true },
];

test('solicitudes: resolución, respuesta y vencidas', () => {
  const r = resumenSolicitudes(sols, P, HOY);
  assert.equal(r.recibidas, 3);
  assert.equal(r.resueltas, 1);
  assert.equal(r.tasaResolucion, 33.33);
  assert.equal(r.tiempoRespuestaDias, 2); // 1 y 3 días
  assert.equal(r.vencidas, 1); // solo s2: la rechazada ya está cerrada
  assert.equal(estaVencida(sols[1], HOY), true);
  assert.equal(estaVencida(sols[2], HOY), false);
});

test('solicitudes: cumplimiento de servicios y plazo por prioridad', () => {
  assert.equal(cumplimientoServicios(sols, P), 50);
  assert.equal(cumplimientoServicios([], P), null);
  assert.equal(fechaLimiteDefecto('2026-12-01', 'Alta'), '2026-12-04');
  assert.equal(fechaLimiteDefecto('2026-12-01', 'Baja'), '2026-12-16');
});

// ---------- Metas, semáforos e ICGL ----------
const metas = combinarMetas();

test('semáforo: más es mejor y menos es mejor', () => {
  assert.equal(semaforo(95, metas.viajesProgramados), 'verde');
  assert.equal(semaforo(85, metas.viajesProgramados), 'amarillo');
  assert.equal(semaforo(70, metas.viajesProgramados), 'rojo');
  assert.equal(semaforo(null, metas.viajesProgramados), 'gris');
  assert.equal(semaforo(0, metas.solicitudesVencidas), 'verde');
  assert.equal(semaforo(2, metas.solicitudesVencidas), 'amarillo');
  assert.equal(semaforo(3, metas.solicitudesVencidas), 'rojo');
});

test('cumplimiento de un KPI: tope 1, sin dato null, y 0 real distinto de sin dato', () => {
  assert.equal(cumplimientoKpi(120, metas.viajesProgramados), 1);
  assert.equal(cumplimientoKpi(45, metas.viajesProgramados), 0.5);
  assert.equal(cumplimientoKpi(0, metas.viajesProgramados), 0);
  assert.equal(cumplimientoKpi(null, metas.viajesProgramados), null);
  assert.equal(cumplimientoKpi(0, metas.solicitudesVencidas), 1);
  assert.equal(cumplimientoKpi(2, metas.solicitudesVencidas), 0.5);
  assert.equal(cumplimientoKpi(4, metas.solicitudesVencidas), 0);
});

test('ICGL: sin datos no se calcula; parcial reparte el peso; completo suma las 6 áreas', () => {
  const sin = icgl(cumplimientoAreas({}, metas), PONDERACIONES_INICIALES);
  assert.equal(sin.estado, 'sin_datos');
  assert.equal(sin.valor, null);
  const parcial = icgl({ transporte: 1, combustible: 0.5, mantenimiento: null, depositos: null, distribucion: null, solicitudes: null }, PONDERACIONES_INICIALES);
  assert.equal(parcial.estado, 'parcial');
  assert.equal(parcial.cobertura, 2);
  assert.equal(parcial.valor, 78.57); // (20×1 + 15×0,5) ÷ 35
  assert.equal(parcial.aportes.find((a) => a.area === 'mantenimiento').aporte, null); // nunca 0 para un área sin datos
  const todo = icgl({ transporte: 1, combustible: 1, mantenimiento: 1, depositos: 1, distribucion: 1, solicitudes: 0 }, PONDERACIONES_INICIALES);
  assert.equal(todo.estado, 'completo');
  assert.equal(todo.valor, 85); // un 0 real (con datos) sí resta
});

test('metas guardadas se combinan con las iniciales', () => {
  const m = combinarMetas({ preventivo: { meta: 80, tolerancia: 5, validada: true, validadaPor: 'Ana' } });
  assert.equal(m.preventivo.meta, 80);
  assert.equal(m.preventivo.validada, true);
  assert.equal(m.exactitudInventario.meta, METAS_INICIALES.exactitudInventario.meta);
  assert.equal(m.exactitudInventario.validada, false);
});

// ---------- Combustible (nuevos) ----------
test('registro de cargas y variación del consumo', () => {
  assert.equal(registroCargas([]), null);
  assert.equal(registroCargas([{ comprobante: 'A-1' }, { comprobante: '  ' }]), 50);
  assert.equal(variacionConsumo([{ litros: 120 }], [{ litros: 100 }]), 20);
  assert.equal(variacionConsumo([{ litros: 120 }], []), null);
});

// ---------- Resumen general ----------
test('resumen sin datos: nada se inventa', () => {
  const r = armarResumen({}, P, HOY, metas, PONDERACIONES_INICIALES);
  assert.equal(r.icgl.estado, 'sin_datos');
  assert.equal(r.transporte.km, null);
  assert.equal(r.combustible.costo.estado, 'sin_datos');
  assert.equal(r.costos.parcial, true);
  assert.equal(r.semaforos.preventivo, 'gris');
  assert.equal(r.valores.solicitudesVencidas, null);
});

test('resumen con datos de prueba (ficticios)', () => {
  const datos = {
    cargas: [
      { fecha: '2026-12-01', km: 10000, litros: 40, importe: 40000, comprobante: 'A' },
      { fecha: '2026-12-10', km: 10250, litros: 25, importe: 50000, comprobante: 'B' },
      { fecha: '2026-12-20', km: 10600, litros: 35, importe: 70000, comprobante: 'C' },
    ],
    solicitudes: sols, distribuciones: dists, mantenimientos: mants,
    sueldos: [{ id: '2026-12', monto: 300000 }],
  };
  const r = armarResumen(datos, P, HOY, metas, PONDERACIONES_INICIALES);
  assert.equal(r.combustible.costo.costoPorKm, 200);
  assert.equal(r.combustible.costo.costoTotal, 120000);
  assert.equal(r.combustible.gastoReal, 160000);
  assert.equal(r.combustible.registro, 100);
  assert.equal(r.costos.total, 160000 + 80000 + 300000);
  assert.equal(r.costos.parcial, false);
  assert.equal(r.icgl.estado, 'parcial');
  assert.equal(r.icgl.cobertura, 4); // combustible, mantenimiento, distribución y solicitudes
});

test('costo operativo de un trimestre: parcial si faltan sueldos', () => {
  const r = costoOperativoPeriodo({ cargas: [], mantenimientos: [], sueldos: [{ id: '2026-10', monto: 100 }] }, periodoTrimestre(2026, 4));
  assert.equal(r.sueldo, 100);
  assert.equal(r.parcial, true);
  assert.ok(r.faltantes.some((f) => f.includes('2026-11')));
});

// ---------- Alertas ----------
test('alertas: stock, preventivo, solicitudes, entregas y conteos', () => {
  const al = calcularAlertas({
    productos, movimientos: movs, planes: [{ id: 'p2', descripcion: 'Frenos', intervaloDias: 10, fechaInicio: '2026-12-01' }],
    mantenimientos: [], solicitudes: sols, distribuciones: dists, cargas: [], viajes: [], conteos: [],
  }, HOY);
  const t = al.map((a) => a.texto).join('\n');
  assert.match(t, /Stock bajo el mínimo: B1/);
  assert.match(t, /preventivo vencido: Frenos/);
  assert.match(t, /Solicitud N.º 2/);
  assert.match(t, /Entrega atrasada/);
  assert.match(t, /ningún conteo físico/);
  assert.equal(al[0].nivel, 'rojo');
});

test('alertas: kilometraje que baja', () => {
  const al = calcularAlertas({ cargas: [{ id: '1', fecha: '2026-12-01', km: 500, comprobante: 'a' }, { id: '2', fecha: '2026-12-05', km: 400, comprobante: 'b' }] }, HOY);
  assert.ok(al.some((a) => a.texto.includes('El kilometraje baja')));
});
