import { useEffect, useMemo, useState } from 'react';
import { addDoc, collection, doc, onSnapshot, orderBy, query, serverTimestamp, updateDoc } from 'firebase/firestore';
import { auth, db } from './firebase.js';
import { alertasConsumo, costoCombustible, rendimiento } from './calculos/combustible.js';

const ars = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' });
const num = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 });
const fechaAr = (iso) => iso.split('-').reverse().join('/');
const hoy = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

const Tarjeta = ({ titulo, valor, nota }) => (
  <div className="rounded-lg border border-slate-200 bg-white p-4">
    <p className="text-sm text-slate-500">{titulo}</p>
    <p className={`mt-2 text-lg font-semibold ${valor ? 'text-slate-900' : 'text-slate-400'}`}>{valor || 'Sin datos suficientes'}</p>
    {nota && <p className="mt-1 text-xs text-slate-500">{nota}</p>}
  </div>
);

export default function Combustible({ perfil }) {
  const [cargas, setCargas] = useState([]);
  const [mes, setMes] = useState(hoy().slice(0, 7));
  const [f, setF] = useState({ fecha: hoy(), km: '', litros: '', importe: '', comprobante: '' });
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [editId, setEditId] = useState(null);
  const [buscar, setBuscar] = useState('');
  const [estadoFiltro, setEstadoFiltro] = useState('todas');

  useEffect(() => onSnapshot(
    query(collection(db, 'cargas'), orderBy('fecha', 'desc')),
    (s) => setCargas(s.docs.map((d) => ({ id: d.id, ...d.data() }))),
    () => setError('No se pudieron leer las cargas. Revisá tu conexión.'),
  ), []);

  const delMes = useMemo(() => cargas.filter((c) => c.fecha.startsWith(mes)), [cargas, mes]);
  const vig = delMes.filter((c) => !c.anulada);
  const r = costoCombustible(delMes);
  const rend = rendimiento(delMes);
  const alertas = alertasConsumo(delMes);
  const litros = vig.reduce((s, c) => s + c.litros, 0);
  const gasto = vig.reduce((s, c) => s + c.importe, 0);

  const guardar = async (e) => {
    e.preventDefault();
    setError('');
    const km = Number(f.km), lts = Number(f.litros), importe = Number(f.importe);
    if (!(km > 0) || !(lts > 0) || !(importe > 0)) return setError('Kilometraje, litros e importe deben ser números mayores que cero.');
    const activas = cargas.filter((c) => !c.anulada && c.id !== editId);
    const previo = activas.filter((c) => c.fecha <= f.fecha).reduce((m, c) => Math.max(m, c.km), 0);
    if (km < previo) return setError(`El kilometraje (${num.format(km)}) es menor al de una carga anterior (${num.format(previo)} km). Revisalo.`);
    const posteriores = activas.filter((c) => c.fecha > f.fecha).map((c) => c.km);
    if (posteriores.length && km > Math.min(...posteriores)) return setError('El kilometraje es mayor al de una carga posterior. Revisá la fecha y el kilometraje.');
    setGuardando(true);
    const datos = {
      fecha: f.fecha, km, litros: lts, importe, precioLitro: Math.round((importe / lts) * 100) / 100,
      comprobante: f.comprobante.trim(),
    };
    try {
      if (editId) {
        await updateDoc(doc(db, 'cargas', editId), { ...datos, modificadoPor: auth.currentUser.uid, modificado: serverTimestamp() });
        setEditId(null);
      } else {
        await addDoc(collection(db, 'cargas'), {
          ...datos, responsable: perfil.nombre, creadoPor: auth.currentUser.uid, anulada: false, creado: serverTimestamp(),
        });
      }
      setF({ ...f, km: '', litros: '', importe: '', comprobante: '' });
    } catch {
      setError(editId ? 'No se pudo guardar el cambio. Revisá tu conexión e intentá de nuevo.' : 'No se pudo guardar la carga. Revisá tu conexión e intentá de nuevo.');
    }
    setGuardando(false);
  };

  const anular = async (c) => {
    if (!window.confirm(`¿Anular la carga del ${fechaAr(c.fecha)}? No se borra: queda marcada como anulada.`)) return;
    try { await updateDoc(doc(db, 'cargas', c.id), { anulada: true, anuladaPor: auth.currentUser.uid, anuladaEn: serverTimestamp() }); }
    catch { setError('No se pudo anular la carga. Intentá de nuevo.'); }
  };

  const editar = (c) => {
    setError('');
    setEditId(c.id);
    setF({ fecha: c.fecha, km: String(c.km), litros: String(c.litros), importe: String(c.importe), comprobante: c.comprobante || '' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const cancelarEdicion = () => { setEditId(null); setError(''); setF({ fecha: hoy(), km: '', litros: '', importe: '', comprobante: '' }); };

  const q = buscar.trim().toLowerCase();
  const visibles = delMes.filter((c) => (estadoFiltro === 'todas' || (estadoFiltro === 'anuladas') === !!c.anulada)
    && (!q || `${c.comprobante || ''} ${c.responsable || ''}`.toLowerCase().includes(q)));

  const campo = 'mt-1 w-full rounded border border-slate-300 p-2';
  const ok = r.estado === 'ok';
  return (
    <>
      <label className="mb-4 block text-sm text-slate-700">Mes
        <input type="month" value={mes} onChange={(e) => setMes(e.target.value)} className="ml-2 rounded border border-slate-300 p-1.5" />
      </label>
      <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <Tarjeta titulo="Costo por km" valor={ok && `${ars.format(r.costoPorKm)}/km`} nota={!ok ? r.motivo : 'No cuenta la primera carga del mes'} />
        <Tarjeta titulo="Costo total de combustible" valor={ok && ars.format(r.costoTotal)} />
        <Tarjeta titulo="Km recorridos" valor={ok && `${num.format(r.km)} km`} />
        <Tarjeta titulo="Litros cargados" valor={vig.length > 0 && `${num.format(litros)} L`} />
        <Tarjeta titulo="Gasto real (todas las cargas)" valor={vig.length > 0 && ars.format(gasto)} />
        <Tarjeta titulo="Rendimiento" valor={rend.estado === 'ok' && `${num.format(rend.kmPorLitro)} km/L`} nota={rend.estado === 'ok' ? 'No cuenta los litros de la primera carga' : rend.motivo} />
      </div>
      {!ok && r.estado === 'inconsistente' && (
        <div role="alert" className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">Inconsistencia de kilometraje: {r.motivo}. No se calcula el costo por km hasta corregirlo.</div>
      )}
      {alertas.length > 0 && (
        <div role="alert" className="mb-6 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <p className="font-medium">Consumo anormal: revisar estas cargas</p>
          <ul className="mt-1 list-disc pl-5">
            {alertas.map((a) => <li key={a.id}>{fechaAr(a.fecha)}: {num.format(a.kmPorLitro)} km/L (promedio del mes: {num.format(a.promedio)} km/L)</li>)}
          </ul>
          <p className="mt-1 text-xs">Si el tanque no se llenó completo, un tramo puede variar sin que haya un problema.</p>
        </div>
      )}

      <form onSubmit={guardar} className="mb-6 rounded-lg border border-slate-200 bg-white p-4">
        <p className="mb-3 font-medium">{editId ? 'Editar carga' : 'Registrar una carga'}</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <label className="text-sm text-slate-700">Fecha<input type="date" required value={f.fecha} onChange={(e) => setF({ ...f, fecha: e.target.value })} className={campo} /></label>
          <label className="text-sm text-slate-700">Kilometraje<input type="number" required min="1" step="any" value={f.km} onChange={(e) => setF({ ...f, km: e.target.value })} className={campo} /></label>
          <label className="text-sm text-slate-700">Litros<input type="number" required min="0.01" step="any" value={f.litros} onChange={(e) => setF({ ...f, litros: e.target.value })} className={campo} /></label>
          <label className="text-sm text-slate-700">Importe total (ARS)<input type="number" required min="0.01" step="any" value={f.importe} onChange={(e) => setF({ ...f, importe: e.target.value })} className={campo} /></label>
          <label className="text-sm text-slate-700">N.º de comprobante<input value={f.comprobante} onChange={(e) => setF({ ...f, comprobante: e.target.value })} className={campo} /></label>
        </div>
        {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
        <button disabled={guardando} className="mt-4 rounded bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-50">{guardando ? 'Guardando…' : editId ? 'Guardar cambios' : 'Guardar carga'}</button>
        {editId && <button type="button" onClick={cancelarEdicion} className="ml-3 mt-4 rounded border border-slate-300 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50">Cancelar</button>}
      </form>

      {delMes.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-300 bg-white p-10 text-center text-slate-500">No existen registros de combustible en este mes.</div>
      ) : (
        <>
        <div className="mb-3 flex flex-wrap gap-3 text-sm text-slate-700">
          <label>Buscar<input value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder="Comprobante o responsable" className="ml-2 rounded border border-slate-300 p-1.5" /></label>
          <label>Mostrar
            <select value={estadoFiltro} onChange={(e) => setEstadoFiltro(e.target.value)} className="ml-2 rounded border border-slate-300 p-1.5">
              <option value="todas">Todas</option><option value="vigentes">Vigentes</option><option value="anuladas">Anuladas</option>
            </select>
          </label>
        </div>
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-600"><tr>
              {['Fecha', 'Km', 'Litros', 'Importe', '$/litro', 'Comprobante', 'Responsable', ''].map((h) => <th key={h} className="p-3 font-medium">{h}</th>)}
            </tr></thead>
            <tbody>
              {visibles.map((c) => (
                <tr key={c.id} className={`border-t border-slate-100 ${c.anulada ? 'text-slate-400 line-through' : ''}`}>
                  <td className="p-3">{fechaAr(c.fecha)}</td><td className="p-3">{num.format(c.km)}</td><td className="p-3">{num.format(c.litros)}</td>
                  <td className="p-3">{ars.format(c.importe)}</td><td className="p-3">{ars.format(c.precioLitro)}</td>
                  <td className="p-3">{c.comprobante || '—'}</td><td className="p-3">{c.responsable}</td>
                  <td className="p-3">{c.anulada ? 'Anulada' : (
                    <span className="flex gap-3">
                      <button onClick={() => editar(c)} className="text-teal-700 hover:underline">Editar</button>
                      <button onClick={() => anular(c)} className="text-red-700 hover:underline">Anular</button>
                    </span>
                  )}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {visibles.length === 0 && <p className="p-6 text-center text-sm text-slate-500">Ninguna carga coincide con la búsqueda.</p>}
        </div>
        </>
      )}
    </>
  );
}
