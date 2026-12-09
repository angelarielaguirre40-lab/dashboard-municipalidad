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
