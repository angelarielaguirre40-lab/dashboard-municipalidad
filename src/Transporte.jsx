import { useEffect, useMemo, useState } from 'react';
import { addDoc, collection, doc, onSnapshot, orderBy, query, serverTimestamp, updateDoc } from 'firebase/firestore';
import { auth, db } from './firebase.js';
import { costoCombustible } from './calculos/combustible.js';
import { ESTADOS_VIAJE, agruparPor, distancia, duracionMin, resumenTransporte } from './calculos/transporte.js';
import { cumplimientoServicios } from './calculos/solicitudes.js';
import { periodoMes } from './calculos/util.js';

const ars = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' });
const num = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 });
const fechaAr = (iso) => iso.split('-').reverse().join('/');
const hoy = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const horas = (min) => (min == null ? null : min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60 ? `${min % 60} min` : ''}`.trim());
const vacio = () => ({
  fecha: hoy(), unidad: '', conductor: '', dependencia: '', motivo: '', origen: '', destino: '',
  kmIni: '', kmFin: '', horaSalida: '', horaRegreso: '', estado: 'Finalizado', programado: false, observaciones: '',
});

const Tarjeta = ({ titulo, valor, nota }) => (
  <div className="rounded-lg border border-slate-200 bg-white p-4">
    <p className="text-sm text-slate-500">{titulo}</p>
    <p className={`mt-2 text-lg font-semibold ${valor ? 'text-slate-900' : 'text-slate-400'}`}>{valor || 'Sin datos suficientes'}</p>
    {nota && <p className="mt-1 text-xs text-slate-500">{nota}</p>}
  </div>
);

export default function Transporte({ perfil }) {
  const [viajes, setViajes] = useState([]);
  const [cargas, setCargas] = useState([]);
  const [solicitudes, setSolicitudes] = useState([]);
  const [mes, setMes] = useState(hoy().slice(0, 7));
  const [f, setF] = useState(vacio());
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [editId, setEditId] = useState(null);
  const [buscar, setBuscar] = useState('');
  const [estadoFiltro, setEstadoFiltro] = useState('todos');
  const [agrupar, setAgrupar] = useState('dependencia');

  useEffect(() => onSnapshot(
    query(collection(db, 'viajes'), orderBy('fecha', 'desc')),
    (s) => setViajes(s.docs.map((d) => ({ id: d.id, ...d.data() }))),
    (err) => setError(`No se pudieron leer los viajes. Revisá tu conexión. (Código técnico: ${err?.code || 'desconocido'})`),
  ), []);
  useEffect(() => onSnapshot(
    collection(db, 'cargas'),
    (s) => setCargas(s.docs.map((d) => ({ id: d.id, ...d.data() }))),
    () => {},
  ), []);

  useEffect(() => onSnapshot(
    collection(db, 'solicitudes'),
    (s) => setSolicitudes(s.docs.map((d) => ({ id: d.id, ...d.data() }))),
    () => {},
  ), []);

  const delMes = useMemo(() => viajes.filter((v) => v.fecha.startsWith(mes)), [viajes, mes]);
  const r = resumenTransporte(delMes, hoy());
  const servicios = cumplimientoServicios(solicitudes, periodoMes(mes));
  const comb = costoCombustible(cargas.filter((c) => c.fecha.startsWith(mes)));
  const filas = agruparPor(delMes, agrupar);
  const sugerencias = (campo) => [...new Set(viajes.map((v) => v[campo]).filter(Boolean))].sort();

  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const aNum = (x) => (x === '' ? null : Number(x));

  const guardar = async (e) => {
    e.preventDefault();
    setError('');
    const kmIni = aNum(f.kmIni), kmFin = aNum(f.kmFin);
    const horaSalida = f.horaSalida || null, horaRegreso = f.horaRegreso || null;
    if (f.estado === 'Finalizado' && (kmIni === null || kmFin === null || !horaSalida || !horaRegreso)) {
      return setError('Para un viaje finalizado completá km inicial, km final, hora de salida y hora de regreso.');
    }
    if ((kmIni !== null && !(kmIni >= 0)) || (kmFin !== null && !(kmFin >= 0))) return setError('Los kilómetros deben ser números mayores o iguales a cero.');
    if (kmIni !== null && kmFin !== null && kmFin < kmIni) return setError(`El km final (${num.format(kmFin)}) es menor al km inicial (${num.format(kmIni)}). Revisalo.`);
    if (horaSalida && horaRegreso && horaRegreso <= horaSalida) return setError('La hora de regreso debe ser posterior a la de salida (los viajes se registran dentro del mismo día).');
    setGuardando(true);
    const datos = {
      fecha: f.fecha, unidad: f.unidad.trim(), conductor: f.conductor.trim(), dependencia: f.dependencia.trim(),
      motivo: f.motivo.trim(), origen: f.origen.trim(), destino: f.destino.trim(), kmIni, kmFin, horaSalida, horaRegreso,
      estado: f.estado, programado: f.programado, observaciones: f.observaciones.trim(),
    };
    try {
      if (editId) {
        await updateDoc(doc(db, 'viajes', editId), { ...datos, modificadoPor: auth.currentUser.uid, modificado: serverTimestamp() });
        setEditId(null);
        setF(vacio());
      } else {
        const numero = viajes.reduce((m, v) => Math.max(m, v.numero || 0), 0) + 1;
        await addDoc(collection(db, 'viajes'), {
          ...datos, numero, responsable: perfil.nombre, creadoPor: auth.currentUser.uid, anulada: false, creado: serverTimestamp(),
        });
        setF({ ...vacio(), fecha: f.fecha, unidad: f.unidad, conductor: f.conductor });
      }
    } catch (err) {
      setError(`${editId ? 'No se pudo guardar el cambio.' : 'No se pudo guardar el viaje.'} Revisá tu conexión e intentá de nuevo. (Código técnico: ${err?.code || err?.message || 'desconocido'})`);
    }
    setGuardando(false);
  };

  const editar = (v) => {
    setError('');
    setEditId(v.id);
    setF({
      fecha: v.fecha, unidad: v.unidad || '', conductor: v.conductor || '', dependencia: v.dependencia || '', motivo: v.motivo || '',
      origen: v.origen || '', destino: v.destino || '', kmIni: v.kmIni == null ? '' : String(v.kmIni), kmFin: v.kmFin == null ? '' : String(v.kmFin),
      horaSalida: v.horaSalida || '', horaRegreso: v.horaRegreso || '', estado: v.estado, programado: !!v.programado, observaciones: v.observaciones || '',
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const cancelarEdicion = () => { setEditId(null); setError(''); setF(vacio()); };

  const anular = async (v) => {
    if (!window.confirm(`¿Anular el viaje N.º ${v.numero} del ${fechaAr(v.fecha)}? No se borra: queda marcado como anulado.`)) return;
    try { await updateDoc(doc(db, 'viajes', v.id), { anulada: true, anuladaPor: auth.currentUser.uid, anuladaEn: serverTimestamp() }); }
    catch (err) { setError(`No se pudo anular el viaje. Intentá de nuevo. (Código técnico: ${err?.code || 'desconocido'})`); }
  };

  const q = buscar.trim().toLowerCase();
  const visibles = delMes.filter((v) => (estadoFiltro === 'todos' || (estadoFiltro === 'anulados' ? v.anulada : !v.anulada && v.estado === estadoFiltro))
    && (!q || `${v.conductor} ${v.dependencia} ${v.destino} ${v.origen} ${v.motivo}`.toLowerCase().includes(q)));

  const campo = 'mt-1 w-full rounded border border-slate-300 p-2';
  const lista = (id, campoDatos) => (
    <datalist id={id}>{sugerencias(campoDatos).map((x) => <option key={x} value={x} />)}</datalist>
  );
  const kmOk = r.km !== null;
  return (
    <>
      <label className="mb-4 block text-sm text-slate-700">Mes
        <input type="month" value={mes} onChange={(e) => setMes(e.target.value)} className="ml-2 rounded border border-slate-300 p-1.5" />
      </label>
      <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <Tarjeta titulo="Viajes realizados" valor={r.realizados > 0 && String(r.realizados)} nota="Viajes finalizados, sin los anulados" />
        <Tarjeta titulo="Kilómetros recorridos" valor={kmOk && `${num.format(r.km)} km`} nota={r.finalizadosSinKm > 0 ? `${r.finalizadosSinKm} viaje(s) finalizado(s) sin km completos` : 'Suma de las distancias de los viajes'} />
        <Tarjeta titulo="Tiempo promedio por viaje" valor={r.tiempoPromedioMin !== null && horas(Math.round(r.tiempoPromedioMin))} />
        <Tarjeta titulo="Cumplimiento de viajes programados" valor={r.cumplimiento !== null && `${num.format(r.cumplimiento)} %`} nota={r.programados > 0 ? `Sobre ${r.programados} viaje(s) programado(s) ya vencidos` : 'Marcá "Viaje programado" al registrar para medirlo'} />
        <Tarjeta titulo="Cumplimiento de servicios" valor={servicios !== null && `${num.format(servicios)} %`} nota="Solicitudes de «Servicio de transporte» resueltas ÷ recibidas" />
        <Tarjeta titulo="Costo por km (solo combustible)" valor={comb.estado === 'ok' && `${ars.format(comb.costoPorKm)}/km`} nota={comb.estado === 'ok' ? 'Calculado en el módulo Combustible' : comb.motivo} />
      </div>

      <form onSubmit={guardar} className="mb-6 rounded-lg border border-slate-200 bg-white p-4">
        <p className="mb-3 font-medium">{editId ? 'Editar viaje' : 'Registrar un viaje'}</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-sm text-slate-700">Fecha<input type="date" required value={f.fecha} onChange={set('fecha')} className={campo} /></label>
          <label className="text-sm text-slate-700">Unidad (patente o nombre)<input required list="l-unidad" value={f.unidad} onChange={set('unidad')} className={campo} />{lista('l-unidad', 'unidad')}</label>
          <label className="text-sm text-slate-700">Conductor<input required list="l-conductor" value={f.conductor} onChange={set('conductor')} className={campo} />{lista('l-conductor', 'conductor')}</label>
          <label className="text-sm text-slate-700">Estado
            <select value={f.estado} onChange={set('estado')} className={campo}>{ESTADOS_VIAJE.map((x) => <option key={x}>{x}</option>)}</select>
          </label>
          <label className="text-sm text-slate-700">Dependencia solicitante<input required list="l-dep" value={f.dependencia} onChange={set('dependencia')} className={campo} />{lista('l-dep', 'dependencia')}</label>
          <label className="text-sm text-slate-700">Motivo<input required list="l-motivo" value={f.motivo} onChange={set('motivo')} className={campo} />{lista('l-motivo', 'motivo')}</label>
          <label className="text-sm text-slate-700">Origen<input required list="l-origen" value={f.origen} onChange={set('origen')} className={campo} />{lista('l-origen', 'origen')}</label>
          <label className="text-sm text-slate-700">Destino<input required list="l-destino" value={f.destino} onChange={set('destino')} className={campo} />{lista('l-destino', 'destino')}</label>
          <label className="text-sm text-slate-700">Km inicial<input type="number" min="0" step="any" value={f.kmIni} onChange={set('kmIni')} className={campo} /></label>
          <label className="text-sm text-slate-700">Km final<input type="number" min="0" step="any" value={f.kmFin} onChange={set('kmFin')} className={campo} /></label>
          <label className="text-sm text-slate-700">Hora de salida<input type="time" value={f.horaSalida} onChange={set('horaSalida')} className={campo} /></label>
          <label className="text-sm text-slate-700">Hora de regreso<input type="time" value={f.horaRegreso} onChange={set('horaRegreso')} className={campo} /></label>
        </div>
        <p className="mt-3 text-sm text-slate-600">
          Distancia: <b>{distancia({ kmIni: aNum(f.kmIni), kmFin: aNum(f.kmFin) }) ?? '—'}{distancia({ kmIni: aNum(f.kmIni), kmFin: aNum(f.kmFin) }) !== null && ' km'}</b>
          {' · '}Duración: <b>{horas(duracionMin({ horaSalida: f.horaSalida, horaRegreso: f.horaRegreso })) ?? '—'}</b>
          <span className="text-slate-400"> (se calculan solas)</span>
        </p>
        <label className="mt-3 flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={f.programado} onChange={set('programado')} />Viaje programado de antemano (cuenta para el cumplimiento)</label>
        <label className="mt-3 block text-sm text-slate-700">Observaciones<textarea rows="2" value={f.observaciones} onChange={set('observaciones')} className={campo} /></label>
        {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
        <button disabled={guardando} className="mt-4 rounded bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-50">{guardando ? 'Guardando…' : editId ? 'Guardar cambios' : 'Guardar viaje'}</button>
        {editId && <button type="button" onClick={cancelarEdicion} className="ml-3 mt-4 rounded border border-slate-300 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50">Cancelar</button>}
      </form>

      {delMes.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-300 bg-white p-10 text-center text-slate-500">Todavía no hay viajes registrados en este mes.</div>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap gap-3 text-sm text-slate-700">
            <label>Buscar<input value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder="Conductor, dependencia, destino…" className="ml-2 rounded border border-slate-300 p-1.5" /></label>
            <label>Mostrar
              <select value={estadoFiltro} onChange={(e) => setEstadoFiltro(e.target.value)} className="ml-2 rounded border border-slate-300 p-1.5">
                <option value="todos">Todos</option>{ESTADOS_VIAJE.map((x) => <option key={x}>{x}</option>)}<option value="anulados">Anulados</option>
              </select>
            </label>
          </div>
          <div className="mb-6 overflow-x-auto rounded-lg border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-600"><tr>
                {['N.º', 'Fecha', 'Conductor', 'Dependencia', 'Origen → destino', 'Motivo', 'Distancia', 'Duración', 'Estado', ''].map((h) => <th key={h} className="p-3 font-medium">{h}</th>)}
              </tr></thead>
              <tbody>
                {visibles.map((v) => (
                  <tr key={v.id} className={`border-t border-slate-100 ${v.anulada ? 'text-slate-400 line-through' : ''}`}>
                    <td className="p-3">{v.numero}</td><td className="p-3">{fechaAr(v.fecha)}</td><td className="p-3">{v.conductor}</td>
                    <td className="p-3">{v.dependencia}</td><td className="p-3">{v.origen} → {v.destino}</td><td className="p-3">{v.motivo}</td>
                    <td className="p-3">{distancia(v) === null ? '—' : `${num.format(distancia(v))} km`}</td>
                    <td className="p-3">{horas(duracionMin(v)) || '—'}</td>
                    <td className="p-3">{v.anulada ? 'Anulado' : v.estado}</td>
                    <td className="p-3">{v.anulada ? '' : (
                      <span className="flex gap-3">
                        <button onClick={() => editar(v)} className="text-teal-700 hover:underline">Editar</button>
                        <button onClick={() => anular(v)} className="text-red-700 hover:underline">Anular</button>
                      </span>
                    )}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {visibles.length === 0 && <p className="p-6 text-center text-sm text-slate-500">Ningún viaje coincide con la búsqueda.</p>}
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-4">
            <label className="text-sm text-slate-700">Análisis del mes por
              <select value={agrupar} onChange={(e) => setAgrupar(e.target.value)} className="ml-2 rounded border border-slate-300 p-1.5">
                <option value="dependencia">Dependencia</option><option value="destino">Destino</option><option value="motivo">Motivo</option>
              </select>
            </label>
            {filas.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">Sin datos suficientes: todavía no hay viajes finalizados en este mes.</p>
            ) : (
              <table className="mt-3 w-full text-left text-sm">
                <thead className="text-slate-600"><tr><th className="py-2 font-medium">{agrupar[0].toUpperCase() + agrupar.slice(1)}</th><th className="py-2 font-medium">Viajes</th><th className="py-2 font-medium">Km</th></tr></thead>
                <tbody>{filas.map((x) => <tr key={x.clave} className="border-t border-slate-100"><td className="py-2">{x.clave}</td><td className="py-2">{x.viajes}</td><td className="py-2">{num.format(x.km)} km</td></tr>)}</tbody>
              </table>
            )}
          </div>
        </>
      )}
    </>
  );
}
