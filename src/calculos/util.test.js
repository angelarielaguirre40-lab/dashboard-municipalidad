import test from 'node:test';
import assert from 'node:assert/strict';
import { diasEntre, enRango, mesesDe, periodoAnio, periodoAnterior, periodoMes, periodoTrimestre, sumarDias } from './util.js';

test('períodos: mes, trimestre y año', () => {
  assert.deepEqual([periodoMes('2026-02').desde, periodoMes('2026-02').hasta], ['2026-02-01', '2026-02-28']);
  assert.equal(periodoMes('2028-02').hasta, '2028-02-29');
  assert.deepEqual([periodoTrimestre(2026, 4).desde, periodoTrimestre(2026, 4).hasta], ['2026-10-01', '2026-12-31']);
  assert.deepEqual([periodoAnio(2026).desde, periodoAnio(2026).hasta], ['2026-01-01', '2026-12-31']);
});

test('período anterior', () => {
  assert.equal(periodoAnterior(periodoMes('2026-01')).desde, '2025-12-01');
  assert.equal(periodoAnterior(periodoTrimestre(2026, 1)).desde, '2025-10-01');
  assert.equal(periodoAnterior(periodoAnio(2026)).desde, '2025-01-01');
});

test('meses de un período, días y rangos', () => {
  assert.deepEqual(mesesDe(periodoTrimestre(2026, 4)), ['2026-10', '2026-11', '2026-12']);
  assert.equal(diasEntre('2026-12-01', '2026-12-10'), 9);
  assert.equal(diasEntre(null, '2026-12-10'), null);
  assert.equal(sumarDias('2026-12-30', 3), '2027-01-02');
  assert.equal(enRango('2026-12-31', periodoMes('2026-12')), true);
  assert.equal(enRango('2027-01-01', periodoMes('2026-12')), false);
});
