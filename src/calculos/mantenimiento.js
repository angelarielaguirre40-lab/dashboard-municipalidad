// Cálculos de Mantenimiento. Funciones puras.
// Mantenimiento: { tipo:'Preventivo'|'Correctivo', sistema, estado, fechaSolicitud, fechaProgramada, fechaInicio, fechaFin, costo, planId, anulada? }
// Plan preventivo: { id, descripcion, intervaloDias, fechaInicio, anulada? }
import { diasEntre, enRango, esNumero, promedio, redondear, suma, sumarDias } from './util.js';

export const ESTADOS_MANT = ['Programado', 'En curso', 'Finalizado', 'Cancelado'];
export const SISTEMAS = ['Motor', 'Frenos', 'Neumáticos', 'Eléctrico', 'Transmisión', 'Suspensión', 'Carrocería', 'Otro'];

const vig = (l) => l.filter((x) => !x.anulada);
// Fecha a la que se imputa el mantenimiento (para el período).
export const fechaImputacion = (m) => m.fechaFin || m.fechaProgramada || m.fechaInicio || m.fechaSolicitud;

export function resumenMantenimiento(todos = [], periodo, hoy) {
  const v = vig(todos);
  const enP = v.filter((m) => enRango(fechaImputacion(m), periodo));
  const prev = enP.filter((m) => m.tipo === 'Preventivo');
  const corr = enP.filter((m) => m.tipo === 'Correctivo');

  const conCosto = enP.filter((m) => m.estado !== 'Cancelado' && esNumero(m.costo));
  const costoTotal = conCosto.length ? redondear(suma(conCosto.map((m) => m.costo))) : null;

  // Cumplimiento preventivo: de los preventivos "vencidos" (finalizados, cancelados o con fecha programada pasada),
  // cuántos se finalizaron.
  const vencidos = prev.filter((m) => m.estado === 'Finalizado' || m.estado === 'Cancelado' || (m.fechaProgramada && m.fechaProgramada < hoy));
  const cumplidos = vencidos.filter((m) => m.estado === 'Finalizado').length;
  const cumplimientoPreventivo = vencidos.length ? redondear((cumplidos / vencidos.length) * 100) : null;

  // Tiempo promedio de reparación (días): de la fecha de inicio a la de finalización, en correctivos finalizados.
  const dias = corr.filter((m) => m.estado === 'Finalizado').map((m) => diasEntre(m.fechaInicio, m.fechaFin)).filter((d) => d !== null && d >= 0);
  const tiempoReparacionDias = promedio(dias);

  // Reincidencia: correctivo cuyo mismo sistema ya tuvo otro correctivo en los 30 días anteriores.
  const base = corr.filter((m) => m.estado !== 'Cancelado' && m.sistema && m.sistema !== 'Otro' && m.fechaSolicitud);
  const todosCorr = v.filter((m) => m.tipo === 'Correctivo' && m.estado !== 'Cancelado' && m.fechaSolicitud);
  const reincidentes = base.filter((c) => todosCorr.some((o) => o !== c && o.sistema === c.sistema
    && o.fechaSolicitud < c.fechaSolicitud && o.fechaSolicitud >= sumarDias(c.fechaSolicitud, -30))).length;
  const reincidencia = base.length ? redondear((reincidentes / base.length) * 100) : null;

  return {
    preventivos: prev.length, correctivos: corr.length, costoTotal,
    cumplimientoPreventivo, preventivosVencidos: vencidos.length,
    tiempoReparacionDias, reincidencia, correctivosEvaluados: base.length,
  };
}

// Estado de cada plan preventivo: cuándo vence el próximo mantenimiento.
export function estadoPlanes(planes = [], mantenimientos = [], hoy, avisoDias = 7) {
  const m = vig(mantenimientos);
  return vig(planes).map((plan) => {
    const hechos = m.filter((x) => x.planId === plan.id && x.tipo === 'Preventivo' && x.estado === 'Finalizado' && x.fechaFin).map((x) => x.fechaFin).sort();
    const ultima = hechos.length ? hechos[hechos.length - 1] : plan.fechaInicio;
    const vence = sumarDias(ultima, plan.intervaloDias);
    const abierto = m.some((x) => x.planId === plan.id && x.tipo === 'Preventivo' && (x.estado === 'Programado' || x.estado === 'En curso'));
    const diasRestantes = diasEntre(hoy, vence);
    const estado = abierto ? 'Programado' : diasRestantes < 0 ? 'Vencido' : diasRestantes <= avisoDias ? 'Por vencer' : 'Al día';
    return { plan, ultima, vence, diasRestantes, estado };
  });
}
