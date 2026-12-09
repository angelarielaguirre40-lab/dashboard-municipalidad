import { useEffect, useMemo, useRef, useState } from 'react';
import { collection, doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { auth, db } from './firebase.js';
import { useColeccion } from './datos.js';
import { ESTADOS_DIST, esCompleta, estaAtrasada, resumenDistribucion } from './calculos/distribucion.js';
import { stockPorProducto } from './calculos/inventario.js';
import { estaAbierta } from './calculos/solicitudes.js';
import { periodoMes } from './calculos/util.js';
import { Aviso, SelectorMes, Tarjeta, fechaAr, hoy, horaAhora, num } from './componentes/ui.jsx';

const campo = 'mt-1 w-full rounded border border-slate-300 p-2';
const vacio = () => ({ dependencia: '', solicitudId: '', fechaSolicitud: hoy(), fechaComprometida: '', estado: 'Pendiente', fechaEntrega: '', recibidoPor: '', observaciones: '', autorizar: false });
const itemVacio = () => ({ productoId: '', solicitada: '', entregada: '' });

// Firma en pantalla: se dibuja con el dedo o el mouse y se guarda como una imagen chica.
function Firma({ onChange }) {
  const ref = useRef(null);
  const activo = useRef(false);
  const limpiar = () => {
    const c = ref.current;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
  };
  useEffect(limpiar, []);
  const punto = (e) => {
    const c = ref.current;
    const r = c.getBoundingClientRect();
    return [((e.clientX - r.left) * c.width) / r.width, ((e.clientY - r.top) * c.height) / r.height];
  };
  const abajo = (e) => {
    activo.current = true;
    ref.current.setPointerCapture?.(e.pointerId);
    const ctx = ref.current.getContext('2d');
    const [x, y] = punto(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 0.1, y + 0.1);
    ctx.stroke();
  };
  const mover = (e) => {
    if (!activo.current) return;
    const ctx = ref.current.getContext('2d');
    const [x, y] = punto(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };
  const arriba = () => {
    if (!activo.current) return;
    activo.current = false;
    onChange(ref.current.toDataURL('image/png'));
  };
  return (
    <div>
      <canvas ref={ref} width="400" height="160" onPointerDown={abajo} onPointerMove={mover} onPointerUp={arriba} onPointerLeave={arriba}
        style={{ touchAction: 'none' }} className="w-full max-w-md rounded border border-slate-300 bg-white" aria-label="Firma del receptor" />
      <button type="button" onClick={() => { limpiar(); onChange(null); }} className="mt-1 text-sm text-slate-600 hover:underline">Borrar firma</button>
    </div>
  );
}

export default function Distribucion({ perfil }) {
  const d = useColeccion('distribuciones');
  const p = useColeccion('productos');
  const mv = useColeccion('movimientos');
  const so = useColeccion('solicitudes');
  const [mes, setMes] = useState(hoy().slice(0, 7));
  const [f, setF] = useState(vacio());
  const [items, setItems] = useState([itemVacio()]);
  const [firma, setFirma] = useState(null);
  const [firmaKey, setFirmaKey] = useState(0);
  const [editId, setEditId] = useState(null);
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [buscar, setBuscar] = useState('');
  const esAdmin = perfil.rol === 'admin';
  const r = resumenDistribucion(d.datos, periodoMes(mes), hoy());
  const stock = useMemo(() => stockPorProducto(mv.datos), [mv.datos]);
  const prods = p.datos.filter((x) => !x.anulada).sort((a, b) => a.codigo.localeCompare(b.codigo));
  const porId = new Map(p.datos.map((x) => [x.id, x]));
  const solicitudes = so.datos.filter((x) => !x.anulada && estaAbierta(x));
  const entregando = f.estado === 'Entregada';

  const reiniciar = () => { setEditId(null); setF(vacio()); setItems([itemVacio()]); setFirma(null); setFirmaKey((k) => k + 1); setError(''); };
  const set = (k) => (e) => {
    const v = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    const extra = {};
    if (k === 'solicitudId' && v) { const s = so.datos.find((x) => x.id === v); if (s && !f.dependencia) extra.dependencia = s.dependencia; }
    setF({ ...f, [k]: v, ...extra });
  };
  const setItem = (i, k) => (e) => setItems(items.map((it, j) => (j === i ? { ...it, [k]: e.target.value } : it)));

  const guardar = async (e) => {
    e.preventDefault();
    setError('');
    if (f.fechaComprometida < f.fechaSolicitud) return setError('La fecha comprometida no puede ser anterior a la de solicitud.');
    if (items.length > 15) return setError('Una distribución admite hasta 15 materiales. Dividila en dos.');
    const ids = items.map((i) => i.productoId);
    if (ids.some((x) => !x)) return setError('Elegí un producto en cada renglón (o quitá los renglones vacíos).');
    if (new Set(ids).size !== ids.length) return setError('Un producto está repetido: sumá las cantidades en un solo renglón.');
    const lista = items.map((i) => {
      const pr = porId.get(i.productoId);
      const solicitada = Number(i.solicitada);
      const entregada = entregando ? (i.entregada === '' ? solicitada : Number(i.entregada)) : 0;
      return { productoId: i.productoId, codigo: pr.codigo, nombre: pr.nombre, solicitada, entregada };
    });
    if (lista.some((i) => !(i.solicitada > 0))) return setError('Las cantidades solicitadas deben ser mayores que cero.');
    if (lista.some((i) => !(i.entregada >= 0))) return setError('Las cantidades entregadas deben ser números mayores o iguales a cero.');
    if (entregando) {
      if (!f.fechaEntrega) return setError('Completá la fecha de entrega.');
      if (f.fechaEntrega < f.fechaSolicitud) return setError('La fecha de entrega no puede ser anterior a la de solicitud.');
      if (!f.recibidoPor.trim()) return setError('Completá el nombre de quien recibe.');
      if (!firma) return setError('Falta la firma en pantalla de quien recibe.');
      const sinStock = lista.find((i) => i.entregada > (stock.get(i.productoId) || 0));
      if (sinStock && !(esAdmin && f.autorizar)) {
        return setError(`No hay stock suficiente de «${sinStock.nombre}» (hay ${num.format(stock.get(sinStock.productoId) || 0)}). No se permite stock negativo sin autorización especial de un Administrador.`);
      }
    }
    setGuardando(true);
    try {
      const uid = auth.currentUser.uid;
      const ref = editId ? doc(db, 'distribuciones', editId) : doc(collection(db, 'distribuciones'));
      const numero = editId ? d.datos.find((x) => x.id === editId).numero : d.datos.reduce((m, x) => Math.max(m, x.numero || 0), 0) + 1;
      const datos = {
        dependencia: f.dependencia.trim(), solicitudId: f.solicitudId || null, fechaSolicitud: f.fechaSolicitud, fechaComprometida: f.fechaComprometida,
        fechaEntrega: entregando ? f.fechaEntrega : null, estado: f.estado, items: lista, recibidoPor: entregando ? f.recibidoPor.trim() : null,
        firma: entregando ? firma : null, firmaHora: entregando ? horaAhora() : null, observaciones: f.observaciones.trim(),
        autorizadoNegativo: !!(esAdmin && f.autorizar),
      };
      const lote = writeBatch(db);
      if (editId) lote.update(ref, { ...datos, modificadoPor: uid, modificado: serverTimestamp() });
      else lote.set(ref, { ...datos, numero, responsable: perfil.nombre, creadoPor: uid, anulada: false, creado: serverTimestamp() });
      // Cada entrega genera su movimiento de salida de inventario (para no duplicar el trabajo).
      if (entregando) {
        for (const i of lista.filter((x) => x.entregada > 0)) {
          lote.set(doc(collection(db, 'movimientos')), {
            productoId: i.productoId, tipo: 'Salida', cantidad: i.entregada, fecha: f.fechaEntrega, fechaPedido: null,
            motivo: `Distribución N.º ${numero} — ${datos.dependencia}`, autorizadoNegativo: !!(esAdmin && f.autorizar),
            origen: 'distribucion', distribucionId: ref.id, responsable: perfil.nombre, creadoPor: uid, anulada: false, creado: serverTimestamp(),
          });
        }
      }
      await lote.commit();
      reiniciar();
    } catch (err) {
      setError(`No se pudo guardar. Revisá tu conexión e intentá de nuevo. (Código técnico: ${err?.code || err?.message || 'desconocido'})`);
    }
    setGuardando(false);
  };

  const editar = (x) => {
    setError('');
    setEditId(x.id);
    setF({ ...vacio(), dependencia: x.dependencia, solicitudId: x.solicitudId || '', fechaSolicitud: x.fechaSolicitud, fechaComprometida: x.fechaComprometida, estado: x.estado, fechaEntrega: x.fechaEntrega || '', recibidoPor: x.recibidoPor || '', observaciones: x.observaciones || '' });
    setItems(x.items.map((i) => ({ productoId: i.productoId, solicitada: String(i.solicitada), entregada: i.entregada ? String(i.entregada) : '' })));
    setFirma(null); setFirmaKey((k) => k + 1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const anular = async (x) => {
    if (!window.confirm(`¿Anular la distribución N.º ${x.numero}? No se borra: queda anulada, y también se anulan sus salidas de inventario.`)) return;
    try {
      const uid = auth.currentUser.uid;
      const marca = { anulada: true, anuladaPor: uid, anuladaEn: serverTimestamp() };
      const lote = writeBatch(db);
      lote.update(doc(db, 'distribuciones', x.id), marca);
      for (const m of mv.datos.filter((y) => y.distribucionId === x.id && !y.anulada)) lote.update(doc(db, 'movimientos', m.id), marca);
      await lote.commit();
    } catch (err) { setError(`No se pudo anular. (Código técnico: ${err?.code || 'desconocido'})`); }
  };

  const comprobante = async (x) => {
    try { const { comprobantePDF } = await import('./exportar.js'); comprobantePDF(x); }
    catch (err) { setError(`No se pudo generar el PDF. (${err?.message || 'error'})`); }
  };

  const delMes = d.datos.filter((x) => (x.fechaSolicitud || '').startsWith(mes));
  const q = buscar.trim().toLowerCase();
  const visibles = delMes.filter((x) => !q || `${x.numero} ${x.dependencia} ${x.estado} ${x.items.map((i) => i.nombre).join(' ')}`.toLowerCase().includes(q));
  const editable = (x) => !x.anulada && (x.estado === 'Pendiente' || x.estado === 'En preparación');
  const sugDep = [...new Set([...d.datos, ...so.datos].map((x) => x.dependencia).filter(Boolean))].sort();

  return (
    <>
      {(d.error || p.error || mv.error || so.error) && <Aviso>{d.error || p.error || mv.error || so.error}</Aviso>}
      <SelectorMes mes={mes} setMes={setMes} />
      <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <Tarjeta titulo="Distribuciones del mes" valor={r.cantidad > 0 && String(r.cantidad)} nota={r.atrasadas > 0 ? `${r.atrasadas} atrasada(s)` : undefined} />
        <Tarjeta titulo="Entregas a tiempo" valor={r.aTiempo !== null && `${num.format(r.aTiempo)} %`} nota="Entregadas hasta la fecha comprometida" />
        <Tarjeta titulo="Entregas completas" valor={r.completas !== null && `${num.format(r.completas)} %`} nota="Se entregó todo lo solicitado" />
        <Tarjeta titulo="Tiempo promedio de entrega" valor={r.tiempoPromedioDias !== null && `${num.format(r.tiempoPromedioDias)} días`} nota="De la solicitud a la entrega" />
        <Tarjeta titulo="Materiales distribuidos" valor={r.materiales !== null && `${num.format(r.materiales)} unidades`} />
      </div>

      <form onSubmit={guardar} className="mb-6 rounded-lg border border-slate-200 bg-white p-4">
        <p className="mb-3 font-medium">{editId ? 'Editar distribución' : 'Registrar una distribución'}</p>
        {prods.length === 0 && <Aviso tipo="aviso">Primero cargá productos en Depósitos: la distribución descuenta del inventario.</Aviso>}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-sm text-slate-700">Dependencia receptora<input required list="l-dist-dep" value={f.dependencia} onChange={set('dependencia')} className={campo} /><datalist id="l-dist-dep">{sugDep.map((x) => <option key={x} value={x} />)}</datalist></label>
          <label className="text-sm text-slate-700">Solicitud asociada
            <select value={f.solicitudId} onChange={set('solicitudId')} className={campo}><option value="">—</option>{solicitudes.map((s) => <option key={s.id} value={s.id}>N.º {s.numero} — {s.dependencia}</option>)}</select>
          </label>
          <label className="text-sm text-slate-700">Fecha de solicitud<input type="date" required value={f.fechaSolicitud} onChange={set('fechaSolicitud')} className={campo} /></label>
          <label className="text-sm text-slate-700">Fecha comprometida<input type="date" required value={f.fechaComprometida} onChange={set('fechaComprometida')} className={campo} /></label>
          <label className="text-sm text-slate-700">Estado
            <select value={f.estado} onChange={set('estado')} className={campo}>{ESTADOS_DIST.map((x) => <option key={x}>{x}</option>)}</select>
          </label>
        </div>

        <p className="mb-2 mt-4 text-sm font-medium text-slate-700">Materiales</p>
        {items.map((it, i) => (
          <div key={i} className="mb-2 grid items-end gap-2 sm:grid-cols-[2fr_1fr_1fr_auto]">
            <label className="text-sm text-slate-700">Producto
              <select required value={it.productoId} onChange={setItem(i, 'productoId')} className={campo}>
                <option value="">Elegí un producto</option>
                {prods.map((x) => <option key={x.id} value={x.id}>{x.codigo} — {x.nombre} (stock {num.format(stock.get(x.id) || 0)})</option>)}
              </select>
            </label>
            <label className="text-sm text-slate-700">Solicitada<input type="number" required min="0.01" step="any" value={it.solicitada} onChange={setItem(i, 'solicitada')} className={campo} /></label>
            {entregando ? (
              <label className="text-sm text-slate-700">Entregada<input type="number" min="0" step="any" placeholder="= solicitada" value={it.entregada} onChange={setItem(i, 'entregada')} className={campo} /></label>
            ) : <span />}
            <button type="button" disabled={items.length === 1} onClick={() => setItems(items.filter((_, j) => j !== i))} className="mb-2 text-sm text-red-700 hover:underline disabled:opacity-40">Quitar</button>
          </div>
        ))}
        {items.length < 15 && <button type="button" onClick={() => setItems([...items, itemVacio()])} className="text-sm text-teal-700 hover:underline">+ Agregar otro material</button>}

        {entregando && (
          <div className="mt-4 rounded border border-slate-200 bg-slate-50 p-3">
            <p className="mb-2 text-sm font-medium text-slate-700">Comprobante de recepción</p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="text-sm text-slate-700">Fecha de entrega<input type="date" required value={f.fechaEntrega} onChange={set('fechaEntrega')} className={campo} /></label>
              <label className="text-sm text-slate-700">Nombre de quien recibe<input required value={f.recibidoPor} onChange={set('recibidoPor')} className={campo} /></label>
            </div>
            <p className="mb-1 mt-3 text-sm text-slate-700">Firma de quien recibe (la hora se registra al guardar)</p>
            <Firma key={firmaKey} onChange={setFirma} />
            {esAdmin && <label className="mt-3 flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={f.autorizar} onChange={set('autorizar')} />Autorizar entregar más de lo que hay en stock (solo Administrador)</label>}
          </div>
        )}
        <label className="mt-3 block text-sm text-slate-700">Observaciones<textarea rows="2" value={f.observaciones} onChange={set('observaciones')} className={campo} /></label>
        {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
        <button disabled={guardando || prods.length === 0} className="mt-4 rounded bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-50">{guardando ? 'Guardando…' : editId ? 'Guardar cambios' : 'Guardar distribución'}</button>
        {editId && <button type="button" onClick={reiniciar} className="ml-3 mt-4 rounded border border-slate-300 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50">Cancelar</button>}
        {entregando && <p className="mt-3 text-xs text-slate-500">Al guardar como «Entregada» se descuenta del inventario y ya no se podrá editar: solo anular.</p>}
      </form>

      {delMes.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-300 bg-white p-10 text-center text-slate-500">No hay distribuciones registradas en este mes.</div>
      ) : (
        <>
          <label className="mb-3 block text-sm text-slate-700">Buscar<input value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder="N.º, dependencia, material…" className="ml-2 rounded border border-slate-300 p-1.5" /></label>
          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-600"><tr>{['N.º', 'Dependencia', 'Solicitud', 'Comprometida', 'Entrega', 'Materiales', 'Estado', ''].map((h, i) => <th key={`${h}${i}`} className="p-3 font-medium">{h}</th>)}</tr></thead>
              <tbody>
                {visibles.map((x) => (
                  <tr key={x.id} className={`border-t border-slate-100 ${x.anulada ? 'text-slate-400 line-through' : ''}`}>
                    <td className="p-3">{x.numero}</td><td className="p-3">{x.dependencia}</td><td className="p-3">{fechaAr(x.fechaSolicitud)}</td>
                    <td className="p-3">{fechaAr(x.fechaComprometida)}</td><td className="p-3">{fechaAr(x.fechaEntrega)}</td>
                    <td className="p-3">{x.items.map((i) => `${i.nombre}: ${num.format(x.estado === 'Entregada' ? i.entregada : i.solicitada)}`).join(', ')}</td>
                    <td className="p-3">{x.anulada ? 'Anulada' : x.estado}{!x.anulada && x.estado === 'Entregada' && !esCompleta(x) && <span className="ml-1 rounded bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">Incompleta</span>}{estaAtrasada(x, hoy()) && <span className="ml-1 rounded bg-red-100 px-2 py-0.5 text-xs font-medium text-red-800">Atrasada</span>}</td>
                    <td className="p-3">{!x.anulada && (
                      <span className="flex flex-wrap gap-3">
                        {x.estado === 'Entregada' && <button type="button" onClick={() => comprobante(x)} className="text-slate-700 hover:underline">Comprobante PDF</button>}
                        {editable(x) && <button type="button" onClick={() => editar(x)} className="text-teal-700 hover:underline">Editar</button>}
                        <button type="button" onClick={() => anular(x)} className="text-red-700 hover:underline">Anular</button>
                      </span>
                    )}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {visibles.length === 0 && <p className="p-6 text-center text-sm text-slate-500">Ninguna distribución coincide con la búsqueda.</p>}
          </div>
        </>
      )}
    </>
  );
}
