// Cálculos de Transporte. Funciones puras: no tocan la pantalla ni la base de datos.
// Cada viaje: { fecha: 'AAAA-MM-DD', estado, programado?, kmIni, kmFin, horaSalida: 'HH:MM', horaRegreso: 'HH:MM',
//               dependencia, destino, motivo, anulada? }

export const ESTADOS_VIAJE = ['Programado', 'En curso', 'Finalizado', 'Cancelado'];

const redondear = (n) => Math.round(n * 100) / 100;
const suma = (l) => l.reduce((s, x) => s + x, 0);
const esNumero = (n) => typeof n === 'number' && Number.isFinite(n);
const aMinutos = (h) => {
  if (typeof h !== 'string' || !/^\d{2}:\d{2}$/.test(h)) return null;
  const [hh, mm] = h.split(':').map(Number);
  return hh * 60 + mm;
};

// Distancia = km final − km inicial. Si falta algún dato o el final es menor: null (sin dato), nunca 0.
export function distancia(v) {
  if (!esNumero(v.kmIni) || !esNumero(v.kmFin) || v.kmFin < v.kmIni) return null;
  return v.kmFin - v.kmIni;
}

// Duración en minutos (el viaje se hace dentro del mismo día). Si falta un dato o el regreso no es posterior: null.
export function duracionMin(v) {
  const s = aMinutos(v.horaSalida);
  const r = aMinutos(v.horaRegreso);
  if (s === null || r === null || r <= s) return null;
  return r - s;
}

// KPIs de Transporte para un conjunto de viajes (por ejemplo, los de un mes). Los anulados no cuentan.
// "hoy" (AAAA-MM-DD) sirve para no castigar viajes programados que todavía no llegaron a su fecha.
export function resumenTransporte(viajes = [], hoy) {
  const vig = viajes.filter((v) => !v.anulada);
  const fin = vig.filter((v) => v.estado === 'Finalizado');
  const dist = fin.map(distancia).filter((d) => d !== null);
  const dur = fin.map(duracionMin).filter((d) => d !== null);
  // Cumplimiento: de los viajes programados que ya "vencieron" (finalizados, cancelados o con fecha pasada),
  // cuántos se realizaron.
  const prog = vig.filter((v) => v.programado && (v.estado === 'Finalizado' || v.estado === 'Cancelado' || (hoy && v.fecha < hoy)));
  const cumplidos = prog.filter((v) => v.estado === 'Finalizado').length;
  return {
    realizados: fin.length,
    km: dist.length ? suma(dist) : null,
    tiempoPromedioMin: dur.length ? redondear(suma(dur) / dur.length) : null,
    programados: prog.length,
    cumplimiento: prog.length ? redondear((cumplidos / prog.length) * 100) : null,
    finalizadosSinKm: fin.length - dist.length,
  };
}

// Análisis por dependencia, destino o motivo: viajes finalizados y km de cada uno.
export function agruparPor(viajes = [], campo) {
  const mapa = new Map();
  for (const v of viajes) {
    if (v.anulada || v.estado !== 'Finalizado') continue;
    const clave = (v[campo] || '').trim() || '(sin dato)';
    const fila = mapa.get(clave) || { clave, viajes: 0, km: 0 };
    fila.viajes += 1;
    fila.km += distancia(v) ?? 0;
    mapa.set(clave, fila);
  }
  return [...mapa.values()].sort((a, b) => b.viajes - a.viajes || a.clave.localeCompare(b.clave));
}
