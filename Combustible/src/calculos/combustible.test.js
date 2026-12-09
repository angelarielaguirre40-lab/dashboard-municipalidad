import test from 'node:test';
import assert from 'node:assert/strict';
import { costoCombustible, costoOperativo, rendimiento, alertasConsumo } from './combustible.js';

const cargas = [
  { fecha: '2026-12-01', km: 10000, importe: 40000 },
  { fecha: '2026-12-10', km: 10250, importe: 50000 },
  { fecha: '2026-12-20', km: 10600, importe: 70000 },
];

test('ejemplo del documento: $200/km y $120.000', () => {
  const r = costoCombustible(cargas);
  assert.equal(r.estado, 'ok');
  assert.equal(r.km, 600);
  assert.equal(r.gasto, 120000);
  assert.equal(r.costoPorKm, 200);
  assert.equal(r.costoTotal, 120000);
});

test('ordena las cargas aunque lleguen desordenadas', () => {
  assert.equal(costoCombustible([...cargas].reverse()).costoPorKm, 200);
});

test('menos de 2 cargas: sin datos (no 0)', () => {
  assert.equal(costoCombustible([]).estado, 'sin_datos');
  assert.equal(costoCombustible([cargas[0]]).estado, 'sin_datos');
});

test('km sin recorrido: sin datos, sin dividir por cero', () => {
  const r = costoCombustible([cargas[0], { ...cargas[1], km: 10000 }]);
  assert.equal(r.estado, 'sin_datos');
});

test('kilometraje que baja: inconsistente', () => {
  const r = costoCombustible([cargas[0], cargas[1], { fecha: '2026-12-25', km: 10100, importe: 1000 }]);
  assert.equal(r.estado, 'inconsistente');
});

test('cargas anuladas no se cuentan', () => {
  const r = costoCombustible([...cargas, { fecha: '2026-12-28', km: 99999, importe: 1, anulada: true }]);
  assert.equal(r.costoPorKm, 200);
});

test('costo operativo completo', () => {
  const r = costoOperativo({ cargas, mantenimiento: [{ costo: 30000 }], sueldo: 500000 });
  assert.equal(r.combustible, 160000);
  assert.equal(r.total, 690000);
  assert.equal(r.parcial, false);
});

test('costo operativo parcial sin sueldo', () => {
  const r = costoOperativo({ cargas, sueldo: null });
  assert.equal(r.parcial, true);
  assert.deepEqual(r.faltantes, ['sueldo']);
});

const conLitros = [
  { id: 'a', fecha: '2026-12-01', km: 10000, litros: 40, importe: 1 },
  { id: 'b', fecha: '2026-12-05', km: 10100, litros: 10, importe: 1 }, // 10 km/L
  { id: 'c', fecha: '2026-12-10', km: 10200, litros: 10, importe: 1 }, // 10 km/L
  { id: 'd', fecha: '2026-12-15', km: 10300, litros: 10, importe: 1 }, // 10 km/L
];

test('rendimiento: km recorridos ÷ litros sin la primera carga', () => {
  assert.equal(rendimiento(conLitros).kmPorLitro, 10);
  assert.equal(rendimiento([conLitros[0]]).estado, 'sin_datos');
});

test('sin alertas cuando el consumo es parejo', () => {
  assert.deepEqual(alertasConsumo(conLitros), []);
});

test('alerta cuando un tramo consume de más (menos km por litro)', () => {
  const r = alertasConsumo([...conLitros, { id: 'e', fecha: '2026-12-20', km: 10320, litros: 20, importe: 1 }]); // 1 km/L
  assert.equal(r.length, 1);
  assert.equal(r[0].id, 'e');
});

test('menos de 3 tramos: no se evalúa alerta', () => {
  assert.deepEqual(alertasConsumo(conLitros.slice(0, 3)), []);
});

test('las cargas anuladas no cuentan en rendimiento ni alertas', () => {
  const r = rendimiento([...conLitros, { id: 'x', fecha: '2026-12-20', km: 10301, litros: 500, importe: 1, anulada: true }]);
  assert.equal(r.kmPorLitro, 10);
});
