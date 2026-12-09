// Cálculos de costos. Funciones puras: no tocan la pantalla ni la base de datos.
// Cada carga: { fecha: 'AAAA-MM-DD', km: número, importe: número, anulada?: boolean }

const redondear = (n) => Math.round(n * 100) / 100;
const vigentes = (lista) => lista.filter((x) => !x.anulada);

// Costo por km (KPI) = combustible ÷ km. La primera carga del período no se cuenta:
// su combustible corresponde a kilómetros anteriores al período.
export function costoCombustible(cargas = []) {
  const v = vigentes(cargas).sort((a, b) => a.fecha.localeCompare(b.fecha) || a.km - b.km);
  if (v.length < 2) return { estado: 'sin_datos', motivo: 'Se necesitan al menos 2 cargas en el período' };
  for (let i = 1; i < v.length; i++) {
    if (v[i].km < v[i - 1].km) return { estado: 'inconsistente', motivo: `El kilometraje baja en la carga del ${v[i].fecha}` };
  }
  const km = v[v.length - 1].km - v[0].km;
  if (km <= 0) return { estado: 'sin_datos', motivo: 'No hay kilómetros recorridos en el período' };
  const gasto = v.slice(1).reduce((suma, c) => suma + c.importe, 0);
  const costoPorKm = gasto / km;
  return { estado: 'ok', km, gasto: redondear(gasto), costoPorKm: redondear(costoPorKm), costoTotal: redondear(costoPorKm * km) };
}

// Costo total operativo = combustible (gasto real, todas las cargas) + mantenimiento + sueldo.
// Si falta el sueldo o no hay cargas, el total se marca como parcial.
export function costoOperativo({ cargas = [], mantenimiento = [], sueldo = null } = {}) {
  const cv = vigentes(cargas);
  const combustible = cv.reduce((s, c) => s + c.importe, 0);
  const mant = vigentes(mantenimiento).reduce((s, m) => s + m.costo, 0);
  const faltantes = [];
  if (cv.length === 0) faltantes.push('combustible');
  if (sueldo == null) faltantes.push('sueldo');
  return {
    combustible: redondear(combustible),
    mantenimiento: redondear(mant),
    sueldo: sueldo ?? 0,
    total: redondear(combustible + mant + (sueldo ?? 0)),
    parcial: faltantes.length > 0,
    faltantes,
  };
}

// Rendimiento (km por litro) = km recorridos ÷ litros, sin los litros de la primera carga
// (esos litros corresponden a kilómetros anteriores al período).
export function rendimiento(cargas = []) {
  const v = vigentes(cargas).sort((a, b) => a.fecha.localeCompare(b.fecha) || a.km - b.km);
  if (v.length < 2) return { estado: 'sin_datos', motivo: 'Se necesitan al menos 2 cargas en el período' };
  const km = v[v.length - 1].km - v[0].km;
  const litros = v.slice(1).reduce((s, c) => s + c.litros, 0);
  if (km <= 0 || litros <= 0) return { estado: 'sin_datos', motivo: 'No hay kilómetros o litros suficientes' };
  return { estado: 'ok', kmPorLitro: redondear(km / litros) };
}

// Alerta de consumo anormal: un tramo (entre dos cargas seguidas) cuyo rendimiento se aparta
// más de 30% del promedio del período. Solo se evalúa con 3 o más tramos.
// Es un aviso para revisar, no un error: si el tanque no se llena completo, un tramo puede variar.
export function alertasConsumo(cargas = [], tolerancia = 0.3) {
  const v = vigentes(cargas).sort((a, b) => a.fecha.localeCompare(b.fecha) || a.km - b.km);
  const tramos = [];
  for (let i = 1; i < v.length; i++) {
    const km = v[i].km - v[i - 1].km;
    if (km > 0 && v[i].litros > 0) tramos.push({ id: v[i].id, fecha: v[i].fecha, kmPorLitro: km / v[i].litros });
  }
  if (tramos.length < 3) return [];
  const prom = tramos.reduce((s, t) => s + t.kmPorLitro, 0) / tramos.length;
  return tramos
    .filter((t) => Math.abs(t.kmPorLitro - prom) / prom > tolerancia)
    .map((t) => ({ id: t.id, fecha: t.fecha, kmPorLitro: redondear(t.kmPorLitro), promedio: redondear(prom) }));
}

// Porcentaje de cargas con registro completo (con número de comprobante). Sin cargas: null (sin dato).
// Criterio: no se puede saber cuántas cargas se hicieron sin registrar, así que se mide cuántas de las
// registradas tienen su comprobante.
export function registroCargas(cargas = []) {
  const v = vigentes(cargas);
  if (v.length === 0) return null;
  const completas = v.filter((c) => typeof c.comprobante === 'string' && c.comprobante.trim() !== '').length;
  return redondear((completas / v.length) * 100);
}

// Variación porcentual de los litros cargados entre dos períodos. Sin base de comparación: null.
export function variacionConsumo(cargasActual = [], cargasAnterior = []) {
  const a = vigentes(cargasActual).reduce((s, c) => s + c.litros, 0);
  const b = vigentes(cargasAnterior).reduce((s, c) => s + c.litros, 0);
  if (b <= 0 || a <= 0) return null;
  return redondear(((a - b) / b) * 100);
}
