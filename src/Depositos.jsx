import { useMemo, useState } from 'react';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { auth, db } from './firebase.js';
import { alta, anular, editar, useColeccion } from './datos.js';
import { TIPOS_MOV, efecto, estadoStock, resumenInventario, stockPorProducto } from './calculos/inventario.js';
import { periodoMes } from './calculos/util.js';
import Registros from './componentes/Registros.jsx';
import { Aviso, SelectorMes, Tarjeta, ars, fechaAr, hoy, num } from './componentes/ui.jsx';

const COLOR = { Agotado: 'bg-red-100 text-red-800', 'Bajo el mínimo': 'bg-amber-100 text-amber-800', 'Sobre el máximo': 'bg-sky-100 text-sky-800', Normal: 'bg-green-100 text-green-800' };

function Conteo({ productos, movimientos, conteos, perfil }) {
  const [fecha, setFecha] = useState(hoy());
  const [contado, setContado] = useState({});
  const [obs, setObs] = useState('');
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const stock = useMemo(() => stockPorProducto(movimientos, fecha), [movimientos, fecha]);
  const prods = productos.filter((p) => !p.anulada).sort((a, b) => a.codigo.localeCompare(b.codigo));

  const guardar = async () => {
    setError('');
    const items = prods.filter((p) => contado[p.id] !== undefined && contado[p.id] !== '').map((p) => {
      const c = Number(contado[p.id]);
      const s = stock.get(p.id) || 0;
      return { productoId: p.id, codigo: p.codigo, nombre: p.nombre, sistema: s, contado: c, diferencia: c - s };
    });
    if (!items.length) return setError('Cargá al menos un producto contado.');
    if (items.some((i) => !(i.contado >= 0))) return setError('Las cantidades contadas deben ser números mayores o iguales a cero.');
    setGuardando(true);
    try {
      await addDoc(collection(db, 'conteos'), { fecha, items, observaciones: obs.trim(), responsable: perfil.nombre, creadoPor: auth.currentUser.uid, anulada: false, creado: serverTimestamp() });
      setContado({}); setObs('');
    } catch (err) { setError(`No se pudo guardar el conteo. (Código técnico: ${err?.code || 'desconocido'})`); }
    setGuardando(false);
  };

  const previos = conteos.filter((c) => !c.anulada).sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, 8);
  return (
    <>
      <div className="mb-6 rounded-lg border border-slate-200 bg-white p-4">
        <p className="mb-1 font-medium">Conteo físico semanal</p>
        <p className="mb-3 text-sm text-slate-500">Contá lo que hay en el depósito y cargalo acá. El sistema lo compara con su stock calculado. Los productos que dejes vacíos no se cuentan.</p>
        <label className="mb-3 block text-sm text-slate-700">Fecha del conteo<input type="date" value={fecha} onChange={(e) => setFecha(e.target.value || hoy())} className="ml-2 rounded border border-slate-300 p-1.5" /></label>
        {prods.length === 0 ? <p className="text-sm text-slate-500">Todavía no hay productos cargados.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-slate-600"><tr>{['Código', 'Producto', 'Stock del sistema', 'Contado', 'Diferencia'].map((h) => <th key={h} className="p-2 font-medium">{h}</th>)}</tr></thead>
              <tbody>
                {prods.map((p) => {
                  const s = stock.get(p.id) || 0;
                  const c = contado[p.id];
                  const dif = c === undefined || c === '' ? null : Number(c) - s;
                  return (
                    <tr key={p.id} className="border-t border-slate-100">
                      <td className="p-2">{p.codigo}</td><td className="p-2">{p.nombre}</td><td className="p-2">{num.format(s)} {p.unidad}</td>
                      <td className="p-2"><input type="number" min="0" step="any" value={c ?? ''} onChange={(e) => setContado({ ...contado, [p.id]: e.target.value })} className="w-28 rounded border border-slate-300 p-1.5" /></td>
                      <td className={`p-2 ${dif ? 'font-medium text-red-700' : ''}`}>{dif === null ? '—' : dif === 0 ? 'Sin diferencia' : num.format(dif)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <label className="mt-3 block text-sm text-slate-700">Observaciones<textarea rows="2" value={obs} onChange={(e) => setObs(e.target.value)} className="mt-1 w-full rounded border border-slate-300 p-2" /></label>
        {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
        <button type="button" onClick={guardar} disabled={guardando || prods.length === 0} className="mt-4 rounded bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-50">{guardando ? 'Guardando…' : 'Guardar conteo'}</button>
      </div>
      {previos.length > 0 && (
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <p className="mb-2 font-medium">Últimos conteos</p>
          <table className="w-full text-left text-sm">
            <thead className="text-slate-600"><tr>{['Fecha', 'Productos contados', 'Con diferencia', 'Responsable', ''].map((h) => <th key={h} className="p-2 font-medium">{h}</th>)}</tr></thead>
            <tbody>
              {previos.map((c) => (
                <tr key={c.id} className="border-t border-slate-100">
                  <td className="p-2">{fechaAr(c.fecha)}</td><td className="p-2">{c.items.length}</td><td className="p-2">{c.items.filter((i) => i.contado !== i.sistema).length}</td><td className="p-2">{c.responsable}</td>
                  <td className="p-2"><button type="button" className="text-red-700 hover:underline" onClick={async () => { if (window.confirm('¿Anular este conteo? No se borra: queda marcado como anulado.')) { try { await anular('conteos', c.id); } catch { setError('No se pudo anular el conteo.'); } } }}>Anular</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

export default function Depositos({ perfil }) {
  const p = useColeccion('productos');
  const mv = useColeccion('movimientos');
  const c = useColeccion('conteos');
  const [mes, setMes] = useState(hoy().slice(0, 7));
  const [vista, setVista] = useState('productos');
  const esAdmin = perfil.rol === 'admin';
  const r = resumenInventario({ productos: p.datos, movimientos: mv.datos, conteos: c.datos }, periodoMes(mes));
  const stock = useMemo(() => stockPorProducto(mv.datos), [mv.datos]);
  const prodVig = p.datos.filter((x) => !x.anulada);
  const porId = new Map(p.datos.map((x) => [x.id, x]));

  const camposProd = [
    { k: 'codigo', label: 'Código (único)', req: true },
    { k: 'nombre', label: 'Nombre', req: true },
    { k: 'categoria', label: 'Categoría', sug: true },
    { k: 'unidad', label: 'Unidad de medida', req: true, sug: true },
    { k: 'minimo', label: 'Stock mínimo', tipo: 'number', min: '0', req: true },
    { k: 'maximo', label: 'Stock máximo', tipo: 'number', min: '0' },
    { k: 'ubicacion', label: 'Ubicación', sug: true },
    { k: 'precio', label: 'Precio unitario (ARS, opcional)', tipo: 'number', min: '0' },
    { k: 'descripcion', label: 'Descripción', tipo: 'textarea', ancho: true },
  ];
  const validarProd = (f, filas, editId) => {
    const cod = f.codigo.trim().toLowerCase();
    if (filas.some((x) => !x.anulada && x.id !== editId && x.codigo.trim().toLowerCase() === cod)) return `Ya existe un producto con el código «${f.codigo.trim()}».`;
    if (f.maximo !== '' && Number(f.maximo) < Number(f.minimo)) return 'El stock máximo no puede ser menor al mínimo.';
    return null;
  };
  const columnasProd = [
    { h: 'Código', f: (x) => x.codigo }, { h: 'Nombre', f: (x) => x.nombre }, { h: 'Categoría', f: (x) => x.categoria || '—' }, { h: 'Unidad', f: (x) => x.unidad },
    { h: 'Stock actual', f: (x) => num.format(stock.get(x.id) || 0) }, { h: 'Mín.', f: (x) => num.format(x.minimo) }, { h: 'Máx.', f: (x) => (x.maximo == null ? '—' : num.format(x.maximo)) },
    { h: 'Ubicación', f: (x) => x.ubicacion || '—' }, { h: 'Precio', f: (x) => (x.precio == null ? '—' : ars.format(x.precio)) },
    { h: 'Estado', f: (x) => { const e = estadoStock(x, stock.get(x.id) || 0); return <span className={`rounded px-2 py-0.5 text-xs font-medium ${COLOR[e]}`}>{e}</span>; } },
  ];

  const camposMov = [
    { k: 'fecha', label: 'Fecha', tipo: 'date', req: true, defecto: hoy() },
    { k: 'productoId', label: 'Producto', tipo: 'select', req: true, opciones: prodVig.map((x) => ({ valor: x.id, etiqueta: `${x.codigo} — ${x.nombre}` })) },
    { k: 'tipo', label: 'Tipo de movimiento', tipo: 'select', req: true, opciones: TIPOS_MOV, defecto: 'Entrada' },
    { k: 'cantidad', label: 'Cantidad (en un ajuste puede ser negativa)', tipo: 'number', req: true },
    { k: 'fechaPedido', label: 'Fecha en que se pidió la reposición', tipo: 'date', si: (f) => f.tipo === 'Reposición' },
    { k: 'motivo', label: 'Motivo o detalle' },
    ...(esAdmin ? [{ k: 'autorizadoNegativo', label: 'Autorizar que el stock quede negativo (solo Administrador)', tipo: 'checkbox' }] : []),
  ];
  const validarMov = (f) => {
    const cant = Number(f.cantidad);
    if (!Number.isFinite(cant) || cant === 0) return 'La cantidad debe ser un número distinto de cero.';
    if (f.tipo !== 'Ajuste' && cant < 0) return 'Solo un ajuste puede tener cantidad negativa.';
    if (f.fechaPedido && f.fechaPedido > f.fecha) return 'La fecha del pedido no puede ser posterior a la de la reposición.';
    const resultante = (stock.get(f.productoId) || 0) + efecto({ tipo: f.tipo, cantidad: cant });
    if (resultante < 0 && !(esAdmin && f.autorizadoNegativo)) {
      return `Este movimiento deja el stock en ${num.format(resultante)}. No se permite stock negativo sin autorización especial de un Administrador.`;
    }
    return null;
  };
  const columnasMov = [
    { h: 'Fecha', f: (x) => fechaAr(x.fecha) },
    { h: 'Producto', f: (x) => (porId.get(x.productoId) ? `${porId.get(x.productoId).codigo} — ${porId.get(x.productoId).nombre}` : '—') },
    { h: 'Tipo', f: (x) => x.tipo }, { h: 'Efecto en el stock', f: (x) => { const e = efecto(x); return e > 0 ? `+${num.format(e)}` : num.format(e); } },
    { h: 'Motivo', f: (x) => x.motivo || '—' }, { h: 'Origen', f: (x) => (x.origen === 'distribucion' ? 'Distribución' : 'Manual') }, { h: 'Responsable', f: (x) => x.responsable },
  ];

  const vistas = [['productos', 'Productos'], ['movimientos', 'Movimientos'], ['conteo', 'Conteo semanal']];
  return (
    <>
      {(p.error || mv.error || c.error) && <Aviso>{p.error || mv.error || c.error}</Aviso>}
      <SelectorMes mes={mes} setMes={setMes} />
      <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <Tarjeta titulo="Valor total del inventario" valor={r.valorTotal !== null && ars.format(r.valorTotal)} nota={r.valorTotal !== null && r.productosSinPrecio > 0 ? `${r.productosSinPrecio} producto(s) sin precio no suman` : 'Stock × precio unitario'} />
        <Tarjeta titulo="Productos con stock crítico" valor={r.productos > 0 && String(r.criticos)} nota={r.productos > 0 ? `${r.agotados} agotado(s)` : undefined} />
        <Tarjeta titulo="Exactitud del inventario" valor={r.exactitud !== null && `${num.format(r.exactitud)} %`} nota="Según los conteos físicos del mes" />
        <Tarjeta titulo="Rotación" valor={r.rotacion !== null && `${num.format(r.rotacion)} veces`} nota="Unidades salidas ÷ stock promedio del mes" />
        <Tarjeta titulo="Tiempo de reposición" valor={r.tiempoReposicionDias !== null && `${num.format(r.tiempoReposicionDias)} días`} nota="Del pedido a la reposición" />
      </div>
      <div className="mb-4 flex gap-2">
        {vistas.map(([id, nombre]) => (
          <button key={id} type="button" onClick={() => setVista(id)} className={`rounded px-3 py-1.5 text-sm ${vista === id ? 'bg-teal-700 text-white' : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'}`}>{nombre}</button>
        ))}
      </div>

      {vista === 'productos' && (
        <Registros
          col="productos" perfil={perfil} filas={p.datos} campos={camposProd} columnas={columnasProd} titulo="Registrar un producto" singular="el producto"
          vacio="No se han cargado productos al inventario." etiqueta={(x) => x.nombre} validar={validarProd} placeholderBuscar="Código, nombre, categoría…"
          guardar={async (f, datos, fila, editId) => {
            if (editId) await editar('productos', editId, datos); else await alta('productos', datos, perfil);
          }}
        />
      )}
      {vista === 'movimientos' && (
        <>
          <p className="mb-3 text-sm text-slate-500">El stock de cada producto se calcula sumando sus movimientos: cargá primero una «Entrada» con el stock inicial. Los movimientos no se editan: si hay un error, se anulan y se vuelve a cargar.</p>
          <Registros
            col="movimientos" perfil={perfil} filas={mv.datos} campos={camposMov} columnas={columnasMov} titulo="Registrar un movimiento" singular="el movimiento"
            vacio="No hay movimientos de inventario en este mes." fechaDe={(x) => x.fecha} mes={mes} etiqueta={(x) => `del ${fechaAr(x.fecha)}`}
            validar={validarMov} editable={() => false} anulable={(x) => x.origen !== 'distribucion'} filtroEstado={{ campo: 'tipo', opciones: TIPOS_MOV }}
            placeholderBuscar="Tipo, motivo…"
            guardar={async (f, datos) => {
              const d = { ...datos, cantidad: Number(f.cantidad), fechaPedido: f.tipo === 'Reposición' ? datos.fechaPedido : null, autorizadoNegativo: !!(esAdmin && f.autorizadoNegativo), origen: 'manual' };
              await alta('movimientos', d, perfil);
            }}
          />
        </>
      )}
      {vista === 'conteo' && <Conteo productos={p.datos} movimientos={mv.datos} conteos={c.datos} perfil={perfil} />}
    </>
  );
}
