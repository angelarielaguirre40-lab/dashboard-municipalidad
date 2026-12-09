// Cálculos de Solicitudes. Funciones puras.
// Solicitud: { estado, tipo, prioridad, fechaRecepcion, fechaPrimeraRespuesta, fechaLimite, anulada? }
import { diasEntre, enRango, promedio, redondear, sumarDias } from './util.js';

export const ESTADOS_SOL = ['Recibida', 'En evaluación', 'Aprobada', 'En proceso', 'Pendiente', 'Resuelta', 'Rechazada'];
export const PRIORIDADES = ['Alta', 'Media', 'Baja'];
// Plazo por defecto para resolver (días) según prioridad. Es un criterio inicial: la fecha límite se puede editar.
export const PLAZO_DIAS = { Alta: 3, Media: 7, Baja: 15 };
export const fechaLimiteDefecto = (fechaRecepcion, prioridad) => sumarDias(fechaRecepcion, PLAZO_DIAS[prioridad] ?? 7);

const vig = (l) => l.filter((x) => !x.anulada);
export const estaAbierta = (s) => s.estado !== 'Resuelta' && s.estado !== 'Rechazada';
export const estaVencida = (s, hoy) => !s.anulada && estaAbierta(s) && !!s.fechaLimite && s.fechaLimite < hoy;

export function resumenSolicitudes(todas = [], periodo, hoy) {
  const v = vig(todas);
  const rec = v.filter((s) => enRango(s.fechaRecepcion, periodo));
  const res = rec.filter((s) => s.estado === 'Resuelta');
  const dias = rec.map((s) => diasEntre(s.fechaRecepcion, s.fechaPrimeraRespuesta)).filter((d) => d !== null && d >= 0);
  return {
    recibidas: rec.length, resueltas: res.length,
    tasaResolucion: rec.length ? redondear((res.length / rec.length) * 100) : null,
    tiempoRespuestaDias: promedio(dias),
    vencidas: v.filter((s) => estaVencida(s, hoy)).length, // estado actual, no solo del período
  };
}

// Cumplimiento de servicios de transporte: servicios completados ÷ solicitados × 100.
export function cumplimientoServicios(todas = [], periodo) {
  const sol = vig(todas).filter((s) => s.tipo === 'Servicio de transporte' && enRango(s.fechaRecepcion, periodo));
  if (!sol.length) return null;
  return redondear((sol.filter((s) => s.estado === 'Resuelta').length / sol.length) * 100);
}
