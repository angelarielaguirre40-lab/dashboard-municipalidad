// Arma las tablas de un informe a partir del resumen de un período. Se usa en pantalla, en PDF y en Excel.
// Distingue datos reales, objetivos (metas) y períodos sin información.
import { AREAS } from './indicadores.js';

const fmt = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 });
const ars = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' });
export const SIN_DATOS = 'Sin datos';

export const formatos = {
  n: (v) => fmt.format(v),
  pct: (v) => `${fmt.format(v)} %`,
  ars: (v) => ars.format(v),
  km: (v) => `${fmt.format(v)} km`,
  dias: (v) => `${fmt.format(v)} días`,
  kml: (v) => `${fmt.format(v)} km/L`,
  litros: (v) => `${fmt.format(v)} L`,
  veces: (v) => `${fmt.format(v)} veces`,
  min: (v) => { const m = Math.round(v); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; },
};
const mostrar = (v, f) => (v === null || v === undefined ? SIN_DATOS : formatos[f](v));

// Lista de indicadores de un resumen. Los conteos son "sin datos" si el área no tiene registros en el período.
export function indicadores(r) {
  const cuenta = (area, v) => (r.registros[area] > 0 ? v : null);
  const t = r.transporte, c = r.combustible, m = r.mantenimiento, i = r.inventario, d = r.distribucion, s = r.solicitudes;
  return [
    { area: 'transporte', nombre: 'Viajes realizados', valor: cuenta('transporte', t.realizados), f: 'n' },
    { area: 'transporte', nombre: 'Kilómetros recorridos', valor: t.km, f: 'km' },
    { area: 'transporte', nombre: 'Tiempo promedio por viaje', valor: t.tiempoPromedioMin, f: 'min' },
    { area: 'transporte', nombre: 'Cumplimiento de viajes programados', valor: t.cumplimiento, f: 'pct' },
    { area: 'transporte', nombre: 'Cumplimiento de servicios', valor: t.cumplimientoServicios, f: 'pct' },
    { area: 'combustible', nombre: 'Costo por km', valor: c.costo.estado === 'ok' ? c.costo.costoPorKm : null, f: 'ars' },
    { area: 'combustible', nombre: 'Costo total de combustible (control cruzado)', valor: c.costo.estado === 'ok' ? c.costo.costoTotal : null, f: 'ars' },
    { area: 'combustible', nombre: 'Gasto real (todas las cargas)', valor: c.gastoReal, f: 'ars' },
    { area: 'combustible', nombre: 'Litros cargados', valor: c.litros, f: 'litros' },
    { area: 'combustible', nombre: 'Rendimiento', valor: c.rendimiento, f: 'kml' },
    { area: 'combustible', nombre: 'Variación del consumo vs. período anterior', valor: c.variacion, f: 'pct' },
    { area: 'combustible', nombre: 'Cargas con comprobante', valor: c.registro, f: 'pct' },
    { area: 'mantenimiento', nombre: 'Mantenimientos preventivos', valor: cuenta('mantenimiento', m.preventivos), f: 'n' },
    { area: 'mantenimiento', nombre: 'Mantenimientos correctivos', valor: cuenta('mantenimiento', m.correctivos), f: 'n' },
    { area: 'mantenimiento', nombre: 'Costo total de mantenimiento', valor: m.costoTotal, f: 'ars' },
    { area: 'mantenimiento', nombre: 'Cumplimiento preventivo', valor: m.cumplimientoPreventivo, f: 'pct' },
    { area: 'mantenimiento', nombre: 'Tiempo promedio de reparación', valor: m.tiempoReparacionDias, f: 'dias' },
    { area: 'mantenimiento', nombre: 'Tasa de reincidencia', valor: m.reincidencia, f: 'pct' },
    { area: 'depositos', nombre: 'Valor del inventario', valor: i.valorTotal, f: 'ars' },
    { area: 'depositos', nombre: 'Productos con stock crítico', valor: cuenta('depositos', i.criticos), f: 'n' },
    { area: 'depositos', nombre: 'Exactitud del inventario', valor: i.exactitud, f: 'pct' },
    { area: 'depositos', nombre: 'Rotación', valor: i.rotacion, f: 'veces' },
    { area: 'depositos', nombre: 'Tiempo de reposición', valor: i.tiempoReposicionDias, f: 'dias' },
    { area: 'distribucion', nombre: 'Distribuciones', valor: cuenta('distribucion', d.cantidad), f: 'n' },
    { area: 'distribucion', nombre: 'Entregas a tiempo', valor: d.aTiempo, f: 'pct' },
    { area: 'distribucion', nombre: 'Entregas completas', valor: d.completas, f: 'pct' },
    { area: 'distribucion', nombre: 'Tiempo promedio de entrega', valor: d.tiempoPromedioDias, f: 'dias' },
    { area: 'distribucion', nombre: 'Materiales distribuidos', valor: d.materiales, f: 'n' },
    { area: 'solicitudes', nombre: 'Solicitudes recibidas', valor: cuenta('solicitudes', s.recibidas), f: 'n' },
    { area: 'solicitudes', nombre: 'Solicitudes resueltas', valor: cuenta('solicitudes', s.resueltas), f: 'n' },
    { area: 'solicitudes', nombre: 'Tasa de resolución', valor: s.tasaResolucion, f: 'pct' },
    { area: 'solicitudes', nombre: 'Tiempo promedio de respuesta', valor: s.tiempoRespuestaDias, f: 'dias' },
    { area: 'solicitudes', nombre: 'Solicitudes vencidas (hoy)', valor: r.valores.solicitudesVencidas, f: 'n' },
  ];
}

const variacion = (a, b) => (typeof a === 'number' && typeof b === 'number' && b !== 0 ? `${a >= b ? '+' : ''}${fmt.format(((a - b) / Math.abs(b)) * 100)} %` : '—');

// area: 'todas' o el id de un área.
export function armarInforme(actual, anterior, metas, area = 'todas') {
  const incluye = (a) => area === 'todas' || area === a;
  const secciones = [];

  const ic = actual.icgl;
  const estadoIcgl = ic.estado === 'sin_datos' ? 'No disponible: no hay datos suficientes' : ic.estado === 'parcial' ? `Parcial: cobertura de ${ic.cobertura} de ${ic.total} áreas` : 'Completo: las 6 áreas tienen datos';
  secciones.push({
    titulo: 'Índice de Cumplimiento de la Gestión Logística (ICGL)',
    nota: `${estadoIcgl}. ICGL: ${ic.valor === null ? 'No disponible' : formatos.pct(ic.valor)}. Un área sin registros no suma ni resta: se muestra como «${SIN_DATOS}».`,
    columnas: ['Área', 'Ponderación', 'Cumplimiento', 'Aporte al ICGL'],
    filas: ic.aportes.filter((x) => incluye(x.area)).map((x) => [x.nombre, `${x.ponderacion} %`, x.cumplimiento === null ? SIN_DATOS : formatos.pct(x.cumplimiento * 100), x.aporte == null ? SIN_DATOS : `${fmt.format(x.aporte)} pts`]),
  });

  secciones.push({
    titulo: 'Cumplimiento de objetivos (metas)',
    nota: 'Las metas son sugeridas hasta que un usuario las valida en Administración.',
    columnas: ['Indicador', 'Resultado', 'Meta', 'Semáforo', 'Meta validada'],
    filas: Object.entries(metas).filter(([, m]) => incluye(m.area)).map(([k, m]) => [
      m.nombre, actual.valores[k] === null ? SIN_DATOS : (m.unidad === '%' ? formatos.pct(actual.valores[k]) : fmt.format(actual.valores[k])),
      `${m.mayorEsMejor ? '≥' : '≤'} ${fmt.format(m.meta)}${m.unidad ? ` ${m.unidad}` : ''}`,
      { verde: 'En meta', amarillo: 'Desvío moderado', rojo: 'Desvío crítico', gris: SIN_DATOS }[actual.semaforos[k]],
      m.validada ? `Sí (${m.validadaPor})` : 'No (sugerida)',
    ]),
  });

  const ind = indicadores(actual);
  const indAnt = indicadores(anterior);
  const nombreArea = (id) => AREAS.find((a) => a.id === id).nombre;
  secciones.push({
    titulo: 'Detalle por área y comparación con el período anterior',
    nota: `Período: ${actual.periodo.etiqueta}. Comparado con: ${anterior.periodo.etiqueta}.`,
    columnas: ['Área', 'Indicador', actual.periodo.etiqueta, anterior.periodo.etiqueta, 'Variación'],
    filas: ind.map((x, j) => [x, indAnt[j]]).filter(([x]) => incluye(x.area))
      .map(([x, y]) => [nombreArea(x.area), x.nombre, mostrar(x.valor, x.f), mostrar(y.valor, y.f), variacion(x.valor, y.valor)]),
  });

  if (incluye('combustible') || incluye('mantenimiento')) {
    const k = actual.costos;
    secciones.push({
      titulo: 'Costo total operativo (separado del costo por km)',
      nota: k.parcial ? `Total parcial: falta ${k.faltantes.join(' y ')}.` : 'Total completo.',
      columnas: ['Componente', 'Monto'],
      filas: [['Combustible (gasto real)', formatos.ars(k.combustible)], ['Mantenimiento', formatos.ars(k.mantenimiento)], ['Sueldo del conductor', formatos.ars(k.sueldo)], [k.parcial ? 'Total (parcial)' : 'Total', formatos.ars(k.total)]],
    });
  }
  return secciones;
}
