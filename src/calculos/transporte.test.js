import test from 'node:test';
import assert from 'node:assert/strict';
import { agruparPor, distancia, duracionMin, resumenTransporte } from './transporte.js';

test('distancia: km final − km inicial', () => {
  assert.equal(distancia({ kmIni: 10000, kmFin: 10600 }), 600);
  assert.equal(distancia({ kmIni: 10000, kmFin: 10000 }), 0);
});

test('distancia: dato faltante o final menor → sin dato (null)', () => {
  assert.equal(distancia({ kmIni: 10000, kmFin: 9990 }), null);
  assert.equal(distancia({ kmIni: 10000, kmFin: null }), null);
  assert.equal(distancia({}), null);
});

test('duración en minutos', () => {
  assert.equal(duracionMin({ horaSalida: '08:00', horaRegreso: '10:30' }), 150);
});

test('duración: regreso no posterior o dato faltante → null', () => {
  assert.equal(duracionMin({ horaSalida: '10:00', horaRegreso: '09:00' }), null);
  assert.equal(duracionMin({ horaSalida: '10:00', horaRegreso: '10:00' }), null);
  assert.equal(duracionMin({ horaSalida: '10:00' }), null);
  assert.equal(duracionMin({ horaSalida: '8:00', horaRegreso: '10:00' }), null);
});

const viajes = [
  { fecha: '2026-12-02', estado: 'Finalizado', programado: true, kmIni: 100, kmFin: 160, horaSalida: '08:00', horaRegreso: '09:00', dependencia: 'Obras', destino: 'Norte' },
  { fecha: '2026-12-03', estado: 'Finalizado', programado: false, kmIni: 160, kmFin: 200, horaSalida: '10:00', horaRegreso: '12:00', dependencia: 'Obras', destino: 'Sur' },
  { fecha: '2026-12-04', estado: 'Cancelado', programado: true, dependencia: 'Salud', destino: 'Norte' },
  { fecha: '2026-12-05', estado: 'Finalizado', programado: true, kmIni: 200, kmFin: 250, horaSalida: '08:00', horaRegreso: '08:30', dependencia: 'Salud', destino: 'Norte', anulada: true },
];

test('resumen: realizados, km, tiempo promedio y cumplimiento', () => {
  const r = resumenTransporte(viajes, '2026-12-10');
  assert.equal(r.realizados, 2);
  assert.equal(r.km, 100);
  assert.equal(r.tiempoPromedioMin, 90);
  assert.equal(r.programados, 2); // el anulado no cuenta
  assert.equal(r.cumplimiento, 50); // 1 finalizado de 2 programados
});

test('sin viajes finalizados: todo sin dato, no cero', () => {
  const r = resumenTransporte([], '2026-12-10');
  assert.equal(r.realizados, 0);
  assert.equal(r.km, null);
  assert.equal(r.tiempoPromedioMin, null);
  assert.equal(r.cumplimiento, null);
});

test('un viaje programado a futuro todavía no baja el cumplimiento', () => {
  const r = resumenTransporte([...viajes, { fecha: '2026-12-20', estado: 'Programado', programado: true }], '2026-12-10');
  assert.equal(r.programados, 2);
  assert.equal(r.cumplimiento, 50);
});

test('un viaje programado con fecha pasada y sin finalizar sí cuenta como incumplido', () => {
  const r = resumenTransporte([...viajes, { fecha: '2026-12-06', estado: 'Programado', programado: true }], '2026-12-10');
  assert.equal(r.programados, 3);
  assert.equal(r.cumplimiento, 33.33);
});

test('finalizados sin km se avisan', () => {
  const r = resumenTransporte([{ fecha: '2026-12-02', estado: 'Finalizado' }], '2026-12-10');
  assert.equal(r.realizados, 1);
  assert.equal(r.km, null);
  assert.equal(r.finalizadosSinKm, 1);
});

test('agrupar por dependencia: solo finalizados vigentes', () => {
  assert.deepEqual(agruparPor(viajes, 'dependencia'), [{ clave: 'Obras', viajes: 2, km: 100 }]);
  assert.deepEqual(agruparPor(viajes, 'motivo'), [{ clave: '(sin dato)', viajes: 2, km: 100 }]);
});
