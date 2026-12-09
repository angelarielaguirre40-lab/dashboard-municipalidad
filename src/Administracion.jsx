import { useEffect, useState } from 'react';
import { collection, doc, onSnapshot, query, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore';
import { auth, db } from './firebase.js';
import { registrarCambio, useColeccion, useConfig } from './datos.js';
import { AREAS, PONDERACIONES_INICIALES } from './calculos/indicadores.js';
import { Aviso, Estado, ars, hoy, num } from './componentes/ui.jsx';

const campo = 'rounded border border-slate-300 p-1.5';
const fechaHora = (ts) => (ts?.toDate ? ts.toDate().toLocaleString('es-AR') : '—');
const Seccion = ({ titulo, texto, children }) => (
  <section className="mb-8">
    <h2 className="text-lg font-semibold">{titulo}</h2>
    {texto && <p className="mb-3 mt-1 text-sm text-slate-500">{texto}</p>}
    {children}
  </section>
);

function Sueldos({ perfil }) {
  const { datos, error } = useColeccion('sueldos', null);
  const [mes, setMes] = useState(hoy().slice(0, 7));
  const [monto, setMonto] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const guardar = async (e) => {
    e.preventDefault();
    setErr(''); setMsg('');
    const m = Number(monto);
    if (!(m >= 0) || monto === '') return setErr('El sueldo debe ser un número mayor o igual a cero.');
    try {
      await setDoc(doc(db, 'sueldos', mes), { mes, monto: m, cargadoPor: auth.currentUser.uid, cargadoPorNombre: perfil.nombre, cargadoEn: serverTimestamp() });
      await registrarCambio('sueldo', `Sueldo del conductor de ${mes}: ${ars.format(m)}`, perfil);
      setMsg(`Sueldo de ${mes} guardado.`); setMonto('');
    } catch (x) { setErr(`No se pudo guardar. (Código técnico: ${x?.code || 'desconocido'})`); }
  };
  const lista = [...datos].sort((a, b) => b.id.localeCompare(a.id)).slice(0, 12);
  return (
    <Seccion titulo="Sueldo del conductor" texto="Monto mensual cargado a mano. Entra en el costo total operativo, no en el costo por km. Si ya cargaste ese mes, se reemplaza y el cambio queda registrado.">
      {error && <Aviso>{error}</Aviso>}
      <form onSubmit={guardar} className="mb-3 flex flex-wrap items-end gap-3 rounded-lg border border-slate-200 bg-white p-4">
        <label className="text-sm text-slate-700">Mes<input type="month" required value={mes} onChange={(e) => setMes(e.target.value)} className={`ml-2 ${campo}`} /></label>
        <label className="text-sm text-slate-700">Monto (ARS)<input type="number" min="0" step="any" required value={monto} onChange={(e) => setMonto(e.target.value)} className={`ml-2 ${campo}`} /></label>
        <button className="rounded bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800">Guardar sueldo</button>
        {err && <p role="alert" className="w-full text-sm text-red-700">{err}</p>}
        {msg && <p className="w-full text-sm text-green-700">{msg}</p>}
      </form>
      {lista.length === 0 ? <Estado texto="Todavía no se cargó ningún sueldo." /> : (
        <table className="w-full max-w-lg rounded-lg border border-slate-200 bg-white text-left text-sm">
          <thead className="bg-slate-50 text-slate-600"><tr>{['Mes', 'Monto', 'Cargado por'].map((h) => <th key={h} className="p-2 font-medium">{h}</th>)}</tr></thead>
          <tbody>{lista.map((s) => <tr key={s.id} className="border-t border-slate-100"><td className="p-2">{s.id}</td><td className="p-2">{ars.format(s.monto)}</td><td className="p-2">{s.cargadoPorNombre}</td></tr>)}</tbody>
        </table>
      )}
    </Seccion>
  );
}

function Metas({ perfil }) {
  const { metas } = useConfig();
  const [ed, setEd] = useState({});
  const [err, setErr] = useState('');
  const val = (k, campoK) => ed[k]?.[campoK] ?? String(metas[k][campoK]);
  const guardarItem = async (k, extra) => {
    setErr('');
    const meta = Number(val(k, 'meta')), tolerancia = Number(val(k, 'tolerancia'));
    if (!Number.isFinite(meta) || meta < 0 || !Number.isFinite(tolerancia) || tolerancia < 0) return setErr('La meta y la tolerancia deben ser números mayores o iguales a cero.');
    try {
      await setDoc(doc(db, 'configuracion', 'metas'), { items: { [k]: { meta, tolerancia, validada: false, validadaPor: null, validadaEn: null, ...extra } } }, { merge: true });
      await registrarCambio(extra ? 'meta validada' : 'meta modificada', `${metas[k].nombre}: meta ${meta}, tolerancia ${tolerancia}${extra ? ` — validada por ${perfil.nombre}` : ' (queda sin validar)'}`, perfil);
      setEd((x) => { const n = { ...x }; delete n[k]; return n; });
    } catch (x) { setErr(`No se pudo guardar. (Código técnico: ${x?.code || 'desconocido'})`); }
  };
  return (
    <Seccion titulo="Metas, umbrales y semáforos" texto="Son metas sugeridas: no son estándares oficiales hasta que un usuario las valida. Si cambiás una meta, queda sin validar. Verde: meta alcanzada. Amarillo: dentro de la tolerancia. Rojo: fuera de la tolerancia. En «solicitudes vencidas», menos es mejor.">
      {err && <Aviso>{err}</Aviso>}
      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-slate-600"><tr>{['Indicador', 'Meta', 'Tolerancia', 'Estado de la meta', ''].map((h, i) => <th key={`${h}${i}`} className="p-3 font-medium">{h}</th>)}</tr></thead>
          <tbody>
            {Object.entries(metas).map(([k, m]) => {
              const cambio = !!ed[k];
              return (
                <tr key={k} className="border-t border-slate-100">
                  <td className="p-3">{m.nombre}<span className="block text-xs text-slate-400">{m.mayorEsMejor ? 'Más es mejor' : 'Menos es mejor'}</span></td>
                  <td className="p-3"><input type="number" min="0" step="any" value={val(k, 'meta')} onChange={(e) => setEd({ ...ed, [k]: { ...ed[k], meta: e.target.value } })} className={`w-24 ${campo}`} /> {m.unidad}</td>
                  <td className="p-3"><input type="number" min="0" step="any" value={val(k, 'tolerancia')} onChange={(e) => setEd({ ...ed, [k]: { ...ed[k], tolerancia: e.target.value } })} className={`w-24 ${campo}`} /></td>
                  <td className="p-3 text-xs">{m.validada ? <span className="text-green-700">Validada por {m.validadaPor}</span> : <span className="text-slate-500">Sugerida, sin validar</span>}</td>
                  <td className="p-3">
                    <span className="flex gap-3">
                      {cambio && <button type="button" onClick={() => guardarItem(k)} className="text-teal-700 hover:underline">Guardar cambio</button>}
                      {!cambio && !m.validada && <button type="button" onClick={() => guardarItem(k, { validada: true, validadaPor: perfil.nombre, validadaEn: new Date().toISOString() })} className="text-teal-700 hover:underline">Validar meta</button>}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Seccion>
  );
}

function Ponderaciones({ perfil, esAdmin }) {
  const { ponderaciones } = useConfig();
  const [ed, setEd] = useState(null);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const valores = ed || Object.fromEntries(AREAS.map((a) => [a.id, String(ponderaciones[a.id])]));
  const total = AREAS.reduce((s, a) => s + (Number(valores[a.id]) || 0), 0);
  const guardar = async () => {
    setErr(''); setMsg('');
    const nuevos = Object.fromEntries(AREAS.map((a) => [a.id, Number(valores[a.id])]));
    if (Object.values(nuevos).some((v) => !Number.isFinite(v) || v < 0)) return setErr('Las ponderaciones deben ser números mayores o iguales a cero.');
    if (Math.abs(total - 100) > 0.001) return setErr(`Las ponderaciones deben sumar 100 (ahora suman ${num.format(total)}).`);
    try {
      await setDoc(doc(db, 'configuracion', 'ponderaciones'), { valores: nuevos, modificadoPor: auth.currentUser.uid, modificado: serverTimestamp() });
      const antes = AREAS.map((a) => `${a.nombre} ${ponderaciones[a.id]}%`).join(', ');
      const ahora = AREAS.map((a) => `${a.nombre} ${nuevos[a.id]}%`).join(', ');
      await registrarCambio('ponderaciones del ICGL', `Antes: ${antes}. Ahora: ${ahora}.`, perfil);
      setEd(null); setMsg('Ponderaciones guardadas.');
    } catch (x) { setErr(`No se pudo guardar. (Código técnico: ${x?.code || 'desconocido'})`); }
  };
  return (
    <Seccion titulo="Ponderaciones del ICGL" texto={esAdmin ? 'Qué peso tiene cada área en el índice. Tienen que sumar 100. Cada cambio queda registrado.' : 'Solo un Administrador puede cambiarlas. Cada cambio queda registrado.'}>
      <div className="rounded-lg border border-slate-200 bg-white p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {AREAS.map((a) => (
            <label key={a.id} className="text-sm text-slate-700">{a.nombre} (%)
              <input type="number" min="0" step="any" disabled={!esAdmin} value={valores[a.id]} onChange={(e) => setEd({ ...valores, [a.id]: e.target.value })} className={`mt-1 block w-full ${campo} disabled:bg-slate-100`} />
            </label>
          ))}
        </div>
        <p className={`mt-3 text-sm ${Math.abs(total - 100) > 0.001 ? 'text-red-700' : 'text-slate-600'}`}>Suma: {num.format(total)} %</p>
        {err && <p role="alert" className="mt-2 text-sm text-red-700">{err}</p>}
        {msg && <p className="mt-2 text-sm text-green-700">{msg}</p>}
        {esAdmin && (
          <div className="mt-3 flex gap-3">
            <button type="button" onClick={guardar} className="rounded bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800">Guardar ponderaciones</button>
            <button type="button" onClick={() => setEd(Object.fromEntries(AREAS.map((a) => [a.id, String(PONDERACIONES_INICIALES[a.id])])))} className="rounded border border-slate-300 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50">Volver a los valores iniciales</button>
          </div>
        )}
      </div>
    </Seccion>
  );
}

function Aprobaciones() {
  const [lista, setLista] = useState([]);
  const [err, setErr] = useState('');
  useEffect(() => onSnapshot(query(collection(db, 'usuarios'), where('activo', '==', false)), (s) => setLista(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => setErr('No se pudieron leer las cuentas pendientes.')), []);
  return (
    <Seccion titulo="Cuentas pendientes de aprobación">
      {err && <Aviso>{err}</Aviso>}
      {lista.length === 0 ? <Estado texto="No hay cuentas pendientes de aprobación." /> : (
        <div className="rounded-lg border border-slate-200 bg-white">
          {lista.map((u) => (
            <div key={u.id} className="flex items-center justify-between gap-3 border-b border-slate-100 p-4 last:border-0">
              <div><p className="text-sm font-medium">{u.nombre}</p><p className="text-xs text-slate-500">{u.email}</p></div>
              <button onClick={() => updateDoc(doc(db, 'usuarios', u.id), { activo: true })} className="rounded bg-teal-700 px-3 py-1.5 text-sm text-white hover:bg-teal-800">Aprobar</button>
            </div>
          ))}
        </div>
      )}
    </Seccion>
  );
}

function Historial() {
  const { datos, error } = useColeccion('cambios', 'en');
  return (
    <Seccion titulo="Historial de cambios" texto="Sueldos, metas y ponderaciones: quién lo hizo y cuándo.">
      {error && <Aviso>{error}</Aviso>}
      {datos.length === 0 ? <Estado texto="Todavía no hay cambios registrados." /> : (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-600"><tr>{['Fecha y hora', 'Tipo', 'Detalle', 'Usuario'].map((h) => <th key={h} className="p-3 font-medium">{h}</th>)}</tr></thead>
            <tbody>{datos.slice(0, 30).map((c) => <tr key={c.id} className="border-t border-slate-100"><td className="p-3">{fechaHora(c.en)}</td><td className="p-3">{c.tipo}</td><td className="p-3">{c.detalle}</td><td className="p-3">{c.porNombre}</td></tr>)}</tbody>
          </table>
        </div>
      )}
    </Seccion>
  );
}

export default function Administracion({ perfil }) {
  const esAdmin = perfil.rol === 'admin';
  return (
    <>
      {esAdmin && <Aprobaciones />}
      <Sueldos perfil={perfil} />
      <Metas perfil={perfil} />
      <Ponderaciones perfil={perfil} esAdmin={esAdmin} />
      <Historial />
    </>
  );
}
