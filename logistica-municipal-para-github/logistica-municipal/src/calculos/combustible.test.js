import test from 'node:test';
import assert from 'node:assert/strict';
import { costoCombustible, costoOperativo } from './combustible.js';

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
