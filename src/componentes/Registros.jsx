// Formulario + listado reutilizable: alta, edición, anulación (con auditoría), búsqueda y filtro por estado.
// Cada módulo le dice qué campos tiene y cómo validarlos; este componente se ocupa del resto.
import { Fragment, useState } from 'react';
import { alta, anular as anularDoc, editar as editarDoc } from '../datos.js';

const campoCls = 'mt-1 w-full rounded border border-slate-300 p-2';
const opc = (o) => (typeof o === 'string' ? { valor: o, etiqueta: o } : o);

// Valores iniciales del formulario a partir de la definición de campos.
const vacioDe = (campos, extra = {}) => ({
  ...Object.fromEntries(campos.map((c) => [c.k, c.tipo === 'checkbox' ? false : c.defecto ?? ''])), ...extra,
});
const aFormulario = (campos, fila) => Object.fromEntries(campos.map((c) => {
  const v = fila[c.k];
  if (c.tipo === 'checkbox') return [c.k, !!v];
  if (c.tipo === 'number') return [c.k, v === null || v === undefined ? '' : String(v)];
  return [c.k, v ?? ''];
}));
const aDocumento = (campos, f) => Object.fromEntries(campos.filter((c) => !c.soloFormulario).map((c) => {
  const v = f[c.k];
  if (c.tipo === 'number') return [c.k, v === '' ? null : Number(v)];
  if (c.tipo === 'checkbox') return [c.k, !!v];
  if (c.tipo === 'date' || c.tipo === 'time') return [c.k, v || null];
  return [c.k, typeof v === 'string' ? v.trim() : v];
}));

export default function Registros({
  col, perfil, filas, campos, columnas, titulo, singular, vacio,
  inicial, validar, aDoc, guardar, alCambiar, etiqueta, editable, anulable, anularFn, detalle,
  fechaDe, mes, filtroEstado, placeholderBuscar = 'Buscar…',
}) {
  const [f, setF] = useState(() => vacioDe(campos, inicial?.() || {}));
  const [editId, setEditId] = useState(null);
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [buscar, setBuscar] = useState('');
  const [estadoF, setEstadoF] = useState('todos');
  const [abierto, setAbierto] = useState(null);

  const nuevo = () => vacioDe(campos, inicial?.() || {});
  const cambiar = (c) => (e) => {
    const v = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    setF({ ...f, [c.k]: v, ...(alCambiar?.(c.k, v, f) || {}) });
  };

  const enviar = async (e) => {
    e.preventDefault();
    setError('');
    const msg = validar?.(f, filas, editId);
    if (msg) return setError(msg);
    setGuardando(true);
    const datos = aDoc ? aDoc(f, aDocumento(campos, f), filas, editId) : aDocumento(campos, f);
    try {
      if (guardar) await guardar(f, datos, editId ? filas.find((x) => x.id === editId) : null, editId);
      else if (editId) await editarDoc(col, editId, datos);
      else await alta(col, datos, perfil);
      setEditId(null);
      setF(nuevo());
    } catch (err) {
      setError(`No se pudo guardar. Revisá tu conexión e intentá de nuevo. (Código técnico: ${err?.code || err?.message || 'desconocido'})`);
    }
    setGuardando(false);
  };

  const editarFila = (fila) => {
    setError('');
    setEditId(fila.id);
    setF({ ...nuevo(), ...aFormulario(campos, fila) });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const cancelar = () => { setEditId(null); setError(''); setF(nuevo()); };

  const anularFila = async (fila) => {
    if (!window.confirm(`¿Anular ${singular} ${etiqueta ? etiqueta(fila) : ''}? No se borra: queda marcado como anulado.`.replace('  ', ' '))) return;
    try { await (anularFn ? anularFn(fila) : anularDoc(col, fila.id)); }
    catch (err) { setError(`No se pudo anular. Intentá de nuevo. (Código técnico: ${err?.code || 'desconocido'})`); }
  };

  const delMes = fechaDe && mes ? filas.filter((x) => (fechaDe(x) || '').startsWith(mes)) : filas;
  const q = buscar.trim().toLowerCase();
  const textoDe = (x) => campos.filter((c) => ['text', 'select', 'textarea'].includes(c.tipo)).map((c) => x[c.k] ?? '').join(' ').toLowerCase();
  const visibles = delMes.filter((x) => (estadoF === 'todos' || (estadoF === 'anulados' ? x.anulada : !x.anulada && x[filtroEstado?.campo] === estadoF))
    && (!q || textoDe(x).includes(q) || String(x.numero ?? '').includes(q)));

  const sugerencias = (c) => [...new Set(filas.map((x) => x[c.k]).filter(Boolean))].sort();

  const renderCampo = (c) => {
    if (c.si && !c.si(f)) return null;
    const comun = { value: f[c.k], onChange: cambiar(c), required: !!(typeof c.req === 'function' ? c.req(f) : c.req) };
    let control;
    if (c.tipo === 'select') {
      control = (
        <select {...comun} className={campoCls}>
          {!comun.required && <option value="">—</option>}
          {comun.required && f[c.k] === '' && <option value="">Elegí una opción</option>}
          {(c.opciones || []).map((o) => { const x = opc(o); return <option key={x.valor} value={x.valor}>{x.etiqueta}</option>; })}
        </select>
      );
    } else if (c.tipo === 'textarea') {
      control = <textarea rows="2" {...comun} className={campoCls} />;
    } else if (c.tipo === 'checkbox') {
      return (
        <label key={c.k} className="flex items-center gap-2 text-sm text-slate-700 sm:col-span-2 lg:col-span-4">
          <input type="checkbox" checked={f[c.k]} onChange={cambiar(c)} />{c.label}
        </label>
      );
    } else {
      const lista = c.sug ? `l-${col}-${c.k}` : undefined;
      control = (
        <>
          <input type={c.tipo || 'text'} {...comun} list={lista} min={c.min} step={c.tipo === 'number' ? c.step || 'any' : undefined} className={campoCls} />
          {lista && <datalist id={lista}>{sugerencias(c).map((x) => <option key={x} value={x} />)}</datalist>}
        </>
      );
    }
    return <label key={c.k} className={`text-sm text-slate-700 ${c.ancho ? 'sm:col-span-2 lg:col-span-4' : ''}`}>{c.label}{control}</label>;
  };

  return (
    <>
      <form onSubmit={enviar} className="mb-6 rounded-lg border border-slate-200 bg-white p-4">
        <p className="mb-3 font-medium">{editId ? `Editar ${singular}` : titulo}</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{campos.map(renderCampo)}</div>
        {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
        <button disabled={guardando} className="mt-4 rounded bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-50">{guardando ? 'Guardando…' : editId ? 'Guardar cambios' : 'Guardar'}</button>
        {editId && <button type="button" onClick={cancelar} className="ml-3 mt-4 rounded border border-slate-300 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50">Cancelar</button>}
      </form>

      {delMes.length === 0 ? (
        <div className="mb-6 rounded-lg border border-dashed border-slate-300 bg-white p-10 text-center text-slate-500">{vacio}</div>
      ) : (
        <div className="mb-6">
          <div className="mb-3 flex flex-wrap gap-3 text-sm text-slate-700">
            <label>Buscar<input value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder={placeholderBuscar} className="ml-2 rounded border border-slate-300 p-1.5" /></label>
            {filtroEstado && (
              <label>Mostrar
                <select value={estadoF} onChange={(e) => setEstadoF(e.target.value)} className="ml-2 rounded border border-slate-300 p-1.5">
                  <option value="todos">Todos</option>{filtroEstado.opciones.map((x) => <option key={x}>{x}</option>)}<option value="anulados">Anulados</option>
                </select>
              </label>
            )}
          </div>
          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-600"><tr>
                {[...columnas.map((c) => c.h), ''].map((h, i) => <th key={`${h}-${i}`} className="p-3 font-medium">{h}</th>)}
              </tr></thead>
              <tbody>
                {visibles.map((x) => (
                  <Fragment key={x.id}>
                    <tr className={`border-t border-slate-100 ${x.anulada ? 'text-slate-400 line-through' : ''}`}>
                      {columnas.map((c) => <td key={c.h} className="p-3">{c.f(x)}</td>)}
                      <td className="p-3">
                        {x.anulada ? 'Anulado' : (
                          <span className="flex flex-wrap gap-3">
                            {detalle && <button type="button" onClick={() => setAbierto(abierto === x.id ? null : x.id)} className="text-slate-600 hover:underline">{abierto === x.id ? 'Ocultar' : 'Detalle'}</button>}
                            {(editable ? editable(x) : true) && <button type="button" onClick={() => editarFila(x)} className="text-teal-700 hover:underline">Editar</button>}
                            {(anulable ? anulable(x) : true) && <button type="button" onClick={() => anularFila(x)} className="text-red-700 hover:underline">Anular</button>}
                          </span>
                        )}
                      </td>
                    </tr>
                    {detalle && abierto === x.id && <tr className="bg-slate-50"><td colSpan={columnas.length + 1} className="p-3 text-sm text-slate-700">{detalle(x)}</td></tr>}
                  </Fragment>
                ))}
              </tbody>
            </table>
            {visibles.length === 0 && <p className="p-6 text-center text-sm text-slate-500">Ningún registro coincide con la búsqueda.</p>}
          </div>
        </div>
      )}
    </>
  );
}
