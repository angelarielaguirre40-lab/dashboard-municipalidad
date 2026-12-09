// Utilidades de números, fechas y períodos. Funciones puras.
export const redondear = (n) => Math.round(n * 100) / 100;
export const suma = (l) => l.reduce((s, x) => s + x, 0);
export const promedio = (l) => (l.length ? redondear(suma(l) / l.length) : null);
export const esNumero = (n) => typeof n === 'number' && Number.isFinite(n);
export const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

const pad = (n) => String(n).padStart(2, '0');
const aUTC = (iso) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));

// Días entre dos fechas AAAA-MM-DD (hasta − desde). Si falta alguna: null.
export const diasEntre = (desde, hasta) => (!desde || !hasta ? null : Math.round((aUTC(hasta) - aUTC(desde)) / 86400000));
export const sumarDias = (iso, d) => new Date(aUTC(iso) + d * 86400000).toISOString().slice(0, 10);
export const enRango = (fecha, p) => !!fecha && fecha >= p.desde && fecha <= p.hasta;

// Un período: { tipo, etiqueta, desde, hasta } con fechas AAAA-MM-DD inclusivas.
export function periodoMes(aaaamm) {
  const a = Number(aaaamm.slice(0, 4)), m = Number(aaaamm.slice(5, 7));
  const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return { tipo: 'mes', etiqueta: `${MESES[m - 1]} ${a}`, desde: `${a}-${pad(m)}-01`, hasta: `${a}-${pad(m)}-${pad(ultimo)}` };
}
export function periodoTrimestre(anio, t) {
  const m1 = (t - 1) * 3 + 1;
  const fin = periodoMes(`${anio}-${pad(m1 + 2)}`);
  return { tipo: 'trimestre', etiqueta: `${t}.º trimestre ${anio}`, desde: `${anio}-${pad(m1)}-01`, hasta: fin.hasta };
}
export const periodoAnio = (anio) => ({ tipo: 'anio', etiqueta: String(anio), desde: `${anio}-01-01`, hasta: `${anio}-12-31` });

export function periodoAnterior(p) {
  if (p.tipo === 'mes') {
    const a = Number(p.desde.slice(0, 4)), m = Number(p.desde.slice(5, 7));
    return m === 1 ? periodoMes(`${a - 1}-12`) : periodoMes(`${a}-${pad(m - 1)}`);
  }
  if (p.tipo === 'trimestre') {
    const a = Number(p.desde.slice(0, 4)), t = Math.floor((Number(p.desde.slice(5, 7)) - 1) / 3) + 1;
    return t === 1 ? periodoTrimestre(a - 1, 4) : periodoTrimestre(a, t - 1);
  }
  return periodoAnio(Number(p.desde.slice(0, 4)) - 1);
}

// Lista de meses 'AAAA-MM' que toca un período.
export function mesesDe(p) {
  const out = [];
  let a = Number(p.desde.slice(0, 4)), m = Number(p.desde.slice(5, 7));
  const fa = Number(p.hasta.slice(0, 4)), fm = Number(p.hasta.slice(5, 7));
  while (a < fa || (a === fa && m <= fm)) {
    out.push(`${a}-${pad(m)}`);
    m += 1;
    if (m > 12) { m = 1; a += 1; }
  }
  return out;
}
