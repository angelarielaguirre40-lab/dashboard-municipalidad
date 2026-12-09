// Alertas calculadas con los datos actuales. Cada una dice qué pasa y en qué módulo corregirlo.
import { alertasConsumo } from './combustible.js';
import { estadoPlanes } from './mantenimiento.js';
import { estadoStock, stockPorProducto } from './inventario.js';
import { estaAtrasada } from './distribucion.js';
import { estaVencida } from './solicitudes.js';
import { diasEntre, sumarDias } from './util.js';

const vig = (l = []) => l.filter((x) => !x.anulada);
const fechaAr = (iso) => iso.split('-').reverse().join('/');

export function calcularAlertas(datos, hoy) {
  const { cargas = [], viajes = [], mantenimientos = [], planes = [], productos = [], movimientos = [], conteos = [], distribuciones = [], solicitudes = [] } = datos;
  const out = [];
  const add = (id, nivel, modulo, texto) => out.push({ id, nivel, modulo, texto });

  const stock = stockPorProducto(movimientos);
  for (const p of vig(productos)) {
    const e = estadoStock(p, stock.get(p.id) || 0);
    if (e === 'Agotado') add(`agot-${p.id}`, 'rojo', 'Depósitos', `Producto agotado: ${p.codigo} — ${p.nombre}.`);
    else if (e === 'Bajo el mínimo') add(`min-${p.id}`, 'amarillo', 'Depósitos', `Stock bajo el mínimo: ${p.codigo} — ${p.nombre} (${stock.get(p.id)} de ${p.minimo}).`);
  }
  for (const e of estadoPlanes(planes, mantenimientos, hoy)) {
    if (e.estado === 'Vencido') add(`plan-${e.plan.id}`, 'rojo', 'Mantenimiento', `Mantenimiento preventivo vencido: ${e.plan.descripcion} (venció el ${fechaAr(e.vence)}).`);
    else if (e.estado === 'Por vencer') add(`plan-${e.plan.id}`, 'amarillo', 'Mantenimiento', `Mantenimiento preventivo por vencer: ${e.plan.descripcion} (vence el ${fechaAr(e.vence)}).`);
  }
  for (const s of vig(solicitudes)) {
    if (estaVencida(s, hoy)) add(`sol-${s.id}`, 'rojo', 'Solicitudes', `Solicitud N.º ${s.numero} de ${s.dependencia} vencida (límite ${fechaAr(s.fechaLimite)}).`);
  }
  for (const d of vig(distribuciones)) {
    if (estaAtrasada(d, hoy)) add(`dist-${d.id}`, 'rojo', 'Distribución', `Entrega atrasada: distribución N.º ${d.numero} a ${d.dependencia} (comprometida el ${fechaAr(d.fechaComprometida)}).`);
  }
  // Combustible: consumos anormales (últimos 60 días) e inconsistencias de kilometraje (todas las cargas).
  const recientes = vig(cargas).filter((c) => c.fecha >= sumarDias(hoy, -60));
  for (const a of alertasConsumo(recientes)) add(`cons-${a.id}`, 'amarillo', 'Combustible', `Consumo anormal el ${fechaAr(a.fecha)}: ${a.kmPorLitro} km/L (promedio ${a.promedio} km/L).`);
  const orden = [...vig(cargas)].sort((a, b) => a.fecha.localeCompare(b.fecha) || a.km - b.km);
  for (let i = 1; i < orden.length; i++) {
    if (orden[i].km < orden[i - 1].km) add(`km-${orden[i].id}`, 'rojo', 'Combustible', `El kilometraje baja en la carga del ${fechaAr(orden[i].fecha)}.`);
  }
  // Registros incompletos.
  const sinComp = vig(cargas).filter((c) => !c.comprobante || !String(c.comprobante).trim()).length;
  if (sinComp) add('inc-cargas', 'amarillo', 'Combustible', `${sinComp} carga(s) sin número de comprobante.`);
  const incV = vig(viajes).filter((v) => v.estado === 'Finalizado' && (v.kmIni == null || v.kmFin == null || !v.horaSalida || !v.horaRegreso)).length;
  if (incV) add('inc-viajes', 'amarillo', 'Transporte', `${incV} viaje(s) finalizado(s) sin km u horas completas.`);
  // Conteo físico semanal.
  const cont = vig(conteos).sort((a, b) => b.fecha.localeCompare(a.fecha));
  if (vig(productos).length) {
    if (!cont.length) add('conteo-falta', 'amarillo', 'Depósitos', 'Todavía no se hizo ningún conteo físico semanal.');
    else if (diasEntre(cont[0].fecha, hoy) > 7) add('conteo-viejo', 'amarillo', 'Depósitos', `El último conteo físico fue el ${fechaAr(cont[0].fecha)} (hace más de una semana).`);
  }
  if (cont.length) {
    const dif = (cont[0].items || []).filter((i) => i.contado !== i.sistema);
    if (dif.length) add('conteo-dif', 'rojo', 'Depósitos', `El conteo del ${fechaAr(cont[0].fecha)} tuvo ${dif.length} diferencia(s) con el sistema.`);
  }
  return out.sort((a, b) => (a.nivel === b.nivel ? 0 : a.nivel === 'rojo' ? -1 : 1));
}
