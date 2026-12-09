// Metas, semáforos y el Índice de Cumplimiento de la Gestión Logística (ICGL). Funciones puras.
import { redondear } from './util.js';

export const AREAS = [
  { id: 'transporte', nombre: 'Transporte' },
  { id: 'combustible', nombre: 'Combustible' },
  { id: 'mantenimiento', nombre: 'Mantenimiento' },
  { id: 'depositos', nombre: 'Depósitos e inventarios' },
  { id: 'distribucion', nombre: 'Distribución de materiales' },
  { id: 'solicitudes', nombre: 'Solicitudes' },
];

export const PONDERACIONES_INICIALES = { transporte: 20, combustible: 15, mantenimiento: 20, depositos: 15, distribucion: 15, solicitudes: 15 };

// Metas sugeridas (NO son estándares oficiales hasta que un usuario las valide).
// mayorEsMejor: false = menos es mejor (se invierte el semáforo). tolerancia = desvío admitido para "amarillo".
export const METAS_INICIALES = {
  viajesProgramados: { nombre: 'Cumplimiento de viajes programados', area: 'transporte', meta: 90, tolerancia: 10, unidad: '%', mayorEsMejor: true },
  registroCargas: { nombre: 'Registro de cargas de combustible', area: 'combustible', meta: 100, tolerancia: 10, unidad: '%', mayorEsMejor: true },
  preventivo: { nombre: 'Cumplimiento de mantenimiento preventivo', area: 'mantenimiento', meta: 95, tolerancia: 10, unidad: '%', mayorEsMejor: true },
  exactitudInventario: { nombre: 'Exactitud del inventario', area: 'depositos', meta: 98, tolerancia: 5, unidad: '%', mayorEsMejor: true },
  entregasATiempo: { nombre: 'Entregas a tiempo', area: 'distribucion', meta: 90, tolerancia: 10, unidad: '%', mayorEsMejor: true },
  entregasCompletas: { nombre: 'Entregas completas', area: 'distribucion', meta: 95, tolerancia: 10, unidad: '%', mayorEsMejor: true },
  resolucionSolicitudes: { nombre: 'Resolución de solicitudes', area: 'solicitudes', meta: 90, tolerancia: 10, unidad: '%', mayorEsMejor: true },
  solicitudesVencidas: { nombre: 'Solicitudes vencidas', area: 'solicitudes', meta: 0, tolerancia: 2, unidad: '', mayorEsMejor: false },
};

// Combina las metas guardadas (solo meta, tolerancia y validación) con las definiciones iniciales.
export function combinarMetas(guardadas = {}) {
  const out = {};
  for (const [k, base] of Object.entries(METAS_INICIALES)) {
    const g = guardadas[k] || {};
    out[k] = {
      ...base,
      meta: Number.isFinite(g.meta) ? g.meta : base.meta,
      tolerancia: Number.isFinite(g.tolerancia) ? g.tolerancia : base.tolerancia,
      validada: !!g.validada, validadaPor: g.validadaPor || null, validadaEn: g.validadaEn || null,
    };
  }
  return out;
}

// Semáforo: 'verde' | 'amarillo' | 'rojo' | 'gris' (sin datos).
export function semaforo(valor, m) {
  if (valor === null || valor === undefined || !Number.isFinite(valor)) return 'gris';
  if (m.mayorEsMejor) return valor >= m.meta ? 'verde' : valor >= m.meta - m.tolerancia ? 'amarillo' : 'rojo';
  return valor <= m.meta ? 'verde' : valor <= m.meta + m.tolerancia ? 'amarillo' : 'rojo';
}

// Cumplimiento de un KPI entre 0 y 1. Sin dato: null (nunca 0).
export function cumplimientoKpi(valor, m) {
  if (valor === null || valor === undefined || !Number.isFinite(valor)) return null;
  if (m.mayorEsMejor) return m.meta > 0 ? Math.min(1, Math.max(0, valor / m.meta)) : 1;
  if (valor <= m.meta) return 1;
  return m.tolerancia > 0 ? Math.max(0, 1 - (valor - m.meta) / (2 * m.tolerancia)) : 0;
}

// Cumplimiento por área = promedio del cumplimiento de sus KPIs que tienen dato. Sin ninguno: null.
export function cumplimientoAreas(valores, metas) {
  const out = {};
  for (const a of AREAS) {
    const cs = Object.entries(metas).filter(([, m]) => m.area === a.id).map(([k, m]) => cumplimientoKpi(valores[k], m)).filter((c) => c !== null);
    out[a.id] = cs.length ? cs.reduce((s, c) => s + c, 0) / cs.length : null;
  }
  return out;
}

// ICGL = Σ (Pi × Ci). Solo suma áreas con datos; nunca asigna 0 a un área sin registros.
// completo: las 6 áreas tienen datos. parcial: algunas (se reparte el peso entre las que sí tienen).
// sin_datos: ninguna.
export function icgl(ci, pond) {
  const aportes = AREAS.map((a) => ({ area: a.id, nombre: a.nombre, ponderacion: pond[a.id] ?? 0, cumplimiento: ci[a.id] }));
  const con = aportes.filter((x) => x.cumplimiento !== null);
  const pesoCubierto = con.reduce((s, x) => s + x.ponderacion, 0);
  if (con.length === 0 || pesoCubierto <= 0) return { estado: 'sin_datos', valor: null, cobertura: 0, total: AREAS.length, pesoCubierto: 0, aportes };
  const valor = redondear((con.reduce((s, x) => s + x.ponderacion * x.cumplimiento, 0) / pesoCubierto) * 100);
  return {
    estado: con.length === AREAS.length ? 'completo' : 'parcial', valor, cobertura: con.length, total: AREAS.length, pesoCubierto,
    aportes: aportes.map((x) => ({ ...x, aporte: x.cumplimiento === null ? null : redondear(((x.ponderacion * x.cumplimiento) / pesoCubierto) * 100) })),
  };
}
