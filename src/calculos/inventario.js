// Cálculos de Depósitos e inventarios. Un único depósito. El stock NO se guarda: se calcula desde los movimientos.
// Movimiento: { productoId, tipo, cantidad, fecha, fechaPedido?, anulada? }
// Producto: { id, codigo, nombre, minimo, maximo, precio?, anulada? }
import { diasEntre, enRango, esNumero, promedio, redondear, suma, sumarDias } from './util.js';

export const TIPOS_MOV = ['Entrada', 'Salida', 'Ajuste', 'Transferencia', 'Reposición'];
const vig = (l) => l.filter((x) => !x.anulada);

// Efecto de un movimiento sobre el stock. Entrada y reposición suman; salida resta;
// ajuste usa la cantidad con su signo; transferencia (dentro del único depósito) no cambia el stock.
export function efecto(m) {
  if (m.tipo === 'Salida') return -m.cantidad;
  if (m.tipo === 'Entrada' || m.tipo === 'Reposición' || m.tipo === 'Ajuste') return m.cantidad;
  return 0;
}

// Stock de cada producto hasta una fecha (inclusive). Si no hay fecha, hasta hoy y más allá.
export function stockPorProducto(movimientos = [], hasta) {
  const mapa = new Map();
  for (const m of vig(movimientos)) {
    if (hasta && m.fecha > hasta) continue;
    mapa.set(m.productoId, (mapa.get(m.productoId) || 0) + efecto(m));
  }
  return mapa;
}

export function estadoStock(producto, stock) {
  if (stock <= 0) return 'Agotado';
  if (esNumero(producto.minimo) && stock < producto.minimo) return 'Bajo el mínimo';
  if (esNumero(producto.maximo) && producto.maximo > 0 && stock > producto.maximo) return 'Sobre el máximo';
  return 'Normal';
}

export function resumenInventario({ productos = [], movimientos = [], conteos = [] }, periodo) {
  const prods = vig(productos);
  const stock = stockPorProducto(movimientos);
  const st = (p) => stock.get(p.id) || 0;
  const conPrecio = prods.filter((p) => esNumero(p.precio));
  const valorTotal = conPrecio.length ? redondear(suma(conPrecio.map((p) => Math.max(0, st(p)) * p.precio))) : null;
  const agotados = prods.filter((p) => st(p) <= 0).length;
  const criticos = prods.filter((p) => st(p) <= 0 || (esNumero(p.minimo) && st(p) < p.minimo)).length;

  const movs = vig(movimientos);
  const salidas = suma(movs.filter((m) => m.tipo === 'Salida' && enRango(m.fecha, periodo)).map((m) => m.cantidad));
  const total = (hasta) => suma([...stockPorProducto(movimientos, hasta).values()].map((x) => Math.max(0, x)));
  const prom = (total(sumarDias(periodo.desde, -1)) + total(periodo.hasta)) / 2;
  const rotacion = prom > 0 ? redondear(salidas / prom) : null;

  const reposiciones = movs.filter((m) => m.tipo === 'Reposición' && m.fechaPedido && enRango(m.fecha, periodo))
    .map((m) => diasEntre(m.fechaPedido, m.fecha)).filter((d) => d !== null && d >= 0);
  const tiempoReposicionDias = promedio(reposiciones);

  // Exactitud: de los productos contados en el período, cuántos coincidieron con el sistema.
  const items = vig(conteos).filter((c) => enRango(c.fecha, periodo)).flatMap((c) => c.items || []);
  const exactitud = items.length ? redondear((items.filter((i) => i.contado === i.sistema).length / items.length) * 100) : null;

  return { productos: prods.length, valorTotal, productosSinPrecio: prods.length - conPrecio.length, agotados, criticos, rotacion, tiempoReposicionDias, exactitud, itemsContados: items.length };
}
