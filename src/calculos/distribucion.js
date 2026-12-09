// Cálculos de Distribución de materiales. Funciones puras.
// Distribución: { estado, fechaSolicitud, fechaComprometida, fechaEntrega, items:[{solicitada, entregada}], anulada? }
import { diasEntre, enRango, promedio, redondear, suma } from './util.js';

export const ESTADOS_DIST = ['Pendiente', 'En preparación', 'Entregada', 'Cancelada'];
const vig = (l) => l.filter((x) => !x.anulada);
export const esCompleta = (d) => (d.items || []).length > 0 && d.items.every((i) => i.entregada >= i.solicitada);
export const estaAtrasada = (d, hoy) => !d.anulada && (d.estado === 'Pendiente' || d.estado === 'En preparación') && !!d.fechaComprometida && d.fechaComprometida < hoy;

export function resumenDistribucion(todas = [], periodo, hoy) {
  const enP = vig(todas).filter((d) => enRango(d.fechaSolicitud, periodo) && d.estado !== 'Cancelada');
  const ent = enP.filter((d) => d.estado === 'Entregada');
  const conPlazo = ent.filter((d) => d.fechaComprometida && d.fechaEntrega);
  const aTiempo = conPlazo.length ? redondear((conPlazo.filter((d) => d.fechaEntrega <= d.fechaComprometida).length / conPlazo.length) * 100) : null;
  const completas = ent.length ? redondear((ent.filter(esCompleta).length / ent.length) * 100) : null;
  const dias = ent.map((d) => diasEntre(d.fechaSolicitud, d.fechaEntrega)).filter((x) => x !== null && x >= 0);
  return {
    cantidad: enP.length, entregadas: ent.length,
    materiales: ent.length ? suma(ent.flatMap((d) => d.items.map((i) => i.entregada || 0))) : null,
    aTiempo, completas, tiempoPromedioDias: promedio(dias),
    atrasadas: enP.filter((d) => estaAtrasada(d, hoy)).length,
  };
}
