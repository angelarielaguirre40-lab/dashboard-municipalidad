// Arma TODOS los indicadores de un período a partir de los datos guardados.
// Lo usan el Panel general y los Informes, para que muestren siempre los mismos números.
import { costoCombustible, costoOperativo, rendimiento, registroCargas, variacionConsumo } from './combustible.js';
import { resumenTransporte } from './transporte.js';
import { fechaImputacion, resumenMantenimiento } from './mantenimiento.js';
import { resumenInventario } from './inventario.js';
import { resumenDistribucion } from './distribucion.js';
import { cumplimientoServicios, resumenSolicitudes } from './solicitudes.js';
import { cumplimientoAreas, icgl, semaforo } from './indicadores.js';
import { enRango, mesesDe, periodoAnterior, redondear, suma } from './util.js';

const vig = (l = []) => l.filter((x) => !x.anulada);

// Costo total operativo del período: combustible real + mantenimiento + sueldos de los meses del período.
export function costoOperativoPeriodo({ cargas, mantenimientos, sueldos }, periodo) {
  const cargasP = (cargas || []).filter((c) => enRango(c.fecha, periodo));
  const mantP = vig(mantenimientos).filter((m) => m.estado !== 'Cancelado' && Number.isFinite(m.costo) && enRango(fechaImputacion(m), periodo));
  const meses = mesesDe(periodo);
  const porMes = new Map((sueldos || []).map((s) => [s.id, s.monto]));
  const cargados = meses.filter((m) => Number.isFinite(porMes.get(m)));
  const sinSueldo = meses.filter((m) => !Number.isFinite(porMes.get(m)));
  const r = costoOperativo({ cargas: cargasP, mantenimiento: mantP, sueldo: cargados.length ? suma(cargados.map((m) => porMes.get(m))) : null });
  const faltantes = [...r.faltantes.filter((f) => f !== 'sueldo')];
  if (sinSueldo.length) faltantes.push(sinSueldo.length === meses.length ? 'sueldo' : `sueldo de ${sinSueldo.join(', ')}`);
  return { ...r, faltantes, parcial: faltantes.length > 0 };
}

export function armarResumen(datos, periodo, hoy, metas, pond) {
  const { cargas = [], viajes = [], mantenimientos = [], planes = [], productos = [], movimientos = [], conteos = [],
    distribuciones = [], solicitudes = [], sueldos = [] } = datos;
  const cargasP = cargas.filter((c) => enRango(c.fecha, periodo));
  const cargasAnt = cargas.filter((c) => enRango(c.fecha, periodoAnterior(periodo)));
  const viajesP = viajes.filter((v) => enRango(v.fecha, periodo));

  const transporte = { ...resumenTransporte(viajesP, hoy), cumplimientoServicios: cumplimientoServicios(solicitudes, periodo) };
  const rend = rendimiento(cargasP);
  const combustible = {
    costo: costoCombustible(cargasP),
    rendimiento: rend.estado === 'ok' ? rend.kmPorLitro : null,
    litros: vig(cargasP).length ? redondear(suma(vig(cargasP).map((c) => c.litros))) : null,
    gastoReal: vig(cargasP).length ? redondear(suma(vig(cargasP).map((c) => c.importe))) : null,
    registro: registroCargas(cargasP),
    variacion: variacionConsumo(cargasP, cargasAnt),
  };
  const mantenimiento = resumenMantenimiento(mantenimientos, periodo, hoy);
  const inventario = resumenInventario({ productos, movimientos, conteos }, periodo);
  const distribucion = resumenDistribucion(distribuciones, periodo, hoy);
  const solic = resumenSolicitudes(solicitudes, periodo, hoy);
  const costos = costoOperativoPeriodo({ cargas, mantenimientos, sueldos }, periodo);

  // Valor de cada KPI con meta. Sin dato: null.
  const valores = {
    viajesProgramados: transporte.cumplimiento,
    registroCargas: combustible.registro,
    preventivo: mantenimiento.cumplimientoPreventivo,
    exactitudInventario: inventario.exactitud,
    entregasATiempo: distribucion.aTiempo,
    entregasCompletas: distribucion.completas,
    resolucionSolicitudes: solic.tasaResolucion,
    // Las solicitudes vencidas solo cuentan si hay solicitudes registradas.
    solicitudesVencidas: vig(solicitudes).length ? solic.vencidas : null,
  };
  const semaforos = Object.fromEntries(Object.keys(metas).map((k) => [k, semaforo(valores[k], metas[k])]));
  const cumplimiento = cumplimientoAreas(valores, metas);
  // Cantidad de registros del período en cada área: sirve para distinguir un cero real de "sin información".
  const registros = {
    transporte: vig(viajesP).length, combustible: vig(cargasP).length, mantenimiento: mantenimiento.preventivos + mantenimiento.correctivos,
    depositos: vig(productos).length, distribucion: distribucion.cantidad, solicitudes: solic.recibidas,
  };
  return { periodo, registros, transporte, combustible, mantenimiento, inventario, distribucion, solicitudes: solic, costos, valores, semaforos, cumplimiento, icgl: icgl(cumplimiento, pond) };
}
