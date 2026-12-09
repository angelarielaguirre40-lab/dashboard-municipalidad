import { useEffect, useState } from 'react';
import { createUserWithEmailAndPassword, onAuthStateChanged, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { collection, doc, onSnapshot, query, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore';
import { auth, db } from './firebase.js';
import { costoCombustible } from './calculos/combustible.js';

const MODULOS = [
  { id: 'panel', nombre: 'Panel general', vacio: 'Todavía no hay datos para mostrar. Empezá registrando viajes, cargas o solicitudes.' },
  { id: 'transporte', nombre: 'Transporte', vacio: 'Todavía no hay viajes registrados.' },
  { id: 'combustible', nombre: 'Combustible', vacio: 'No existen registros de combustible.' },
  { id: 'mantenimiento', nombre: 'Mantenimiento', vacio: 'No hay mantenimientos registrados.' },
  { id: 'depositos', nombre: 'Depósitos', vacio: 'No se han cargado productos al inventario.' },
  { id: 'distribucion', nombre: 'Distribución', vacio: 'No hay distribuciones registradas.' },
  { id: 'solicitudes', nombre: 'Solicitudes', vacio: 'No hay solicitudes registradas.' },
  { id: 'informes', nombre: 'Informes', vacio: 'Los informes estarán disponibles cuando haya datos registrados.' },
  { id: 'admin', nombre: 'Administración', vacio: 'Acá se configurarán usuarios, metas y ponderaciones del ICGL.' },
];

const Estado = ({ texto }) => (
  <div className="rounded-lg border border-dashed border-slate-300 bg-white p-10 text-center text-slate-500">{texto}</div>
);

const Tarjeta = ({ titulo, valor = 'Sin datos disponibles', nota }) => (
  <div className="rounded-lg border border-slate-200 bg-white p-4">
    <p className="text-sm text-slate-500">{titulo}</p>
    <p className="mt-2 text-lg font-semibold text-slate-400">{valor}</p>
    {nota && <p className="mt-1 text-xs text-slate-400">{nota}</p>}
  </div>
);

function Panel() {
  const items = ['Viajes realizados', 'Kilómetros recorridos', 'Consumo de combustible', 'Costo por km', 'Costo total operativo', 'Valor del inventario', 'Solicitudes recibidas', 'Cumplimiento de entregas'];
  return (
    <>
      <div className="mb-4 rounded-lg border border-slate-200 bg-white p-4">
        <p className="text-sm text-slate-500">Índice de Cumplimiento de la Gestión Logística (ICGL)</p>
        <p className="mt-2 text-lg font-semibold text-slate-400">No disponible</p>
        <p className="mt-1 text-xs text-slate-400">Cobertura de información: 0 de 6 áreas</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{items.map((t) => <Tarjeta key={t} titulo={t} />)}</div>
    </>
  );
}

function Combustible() {
  const r = costoCombustible([]); // sin cargas todavía: devuelve "sin datos"
  return (
    <>
      <div className="mb-4 grid gap-3 sm:grid-cols-2">
        <Tarjeta titulo="Costo por km" valor={r.estado === 'ok' ? `$ ${r.costoPorKm}` : 'Sin datos suficientes'} nota={r.motivo} />
        <Tarjeta titulo="Costo total de combustible" valor={r.estado === 'ok' ? `$ ${r.costoTotal}` : 'Sin datos suficientes'} />
      </div>
      <Estado texto="No existen registros de combustible." />
    </>
  );
}

function Login() {
  const [crear, setCrear] = useState(false);
  const [nombre, setNombre] = useState('');
  const [email, setEmail] = useState('');
  const [clave, setClave] = useState('');
  const [error, setError] = useState('');
  const enviar = async (e) => {
    e.preventDefault();
    setError('');
    try {
      if (crear) {
        const { user } = await createUserWithEmailAndPassword(auth, email, clave);
        await setDoc(doc(db, 'usuarios', user.uid), { nombre, email, rol: 'usuario', activo: false, creado: serverTimestamp() });
      } else {
        await signInWithEmailAndPassword(auth, email, clave);
      }
    } catch (err) {
      if (!crear) setError('Correo o contraseña incorrectos. Revisalos e intentá de nuevo.');
      else if (err.code === 'auth/email-already-in-use') setError('Ese correo ya tiene una cuenta. Ingresá con tu contraseña.');
      else if (err.code === 'auth/weak-password') setError('La contraseña debe tener al menos 6 caracteres.');
      else setError('No se pudo crear la cuenta. Revisá los datos e intentá de nuevo.');
    }
  };
  const campo = 'mt-1 w-full rounded border border-slate-300 p-2';
  return (
    <main className="grid min-h-screen place-items-center bg-slate-100 p-4">
      <form onSubmit={enviar} className="w-full max-w-sm rounded-lg bg-white p-6 shadow-sm">
        <h1 className="text-xl font-semibold text-slate-900">Logística Municipal</h1>
        <p className="mb-5 text-sm text-slate-500">{crear ? 'Creá tu cuenta' : 'Ingresá con tu usuario'}</p>
        {crear && (
          <label className="mb-3 block text-sm text-slate-700">Nombre y apellido
            <input required value={nombre} onChange={(e) => setNombre(e.target.value)} className={campo} />
          </label>
        )}
        <label className="block text-sm text-slate-700">Correo
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={campo} />
        </label>
        <label className="mt-3 block text-sm text-slate-700">Contraseña
          <input type="password" required minLength={6} value={clave} onChange={(e) => setClave(e.target.value)} className={campo} />
        </label>
        {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
        <button className="mt-5 w-full rounded bg-teal-700 p-2 font-medium text-white hover:bg-teal-800">{crear ? 'Crear cuenta' : 'Ingresar'}</button>
        <button type="button" onClick={() => { setCrear(!crear); setError(''); }} className="mt-3 w-full text-sm text-teal-700 hover:underline">
          {crear ? 'Ya tengo cuenta' : 'Crear una cuenta nueva'}
        </button>
      </form>
    </main>
  );
}

function Pendiente() {
  return (
    <main className="grid min-h-screen place-items-center bg-slate-100 p-4">
      <div className="w-full max-w-sm rounded-lg bg-white p-6 text-center shadow-sm">
        <h1 className="text-lg font-semibold text-slate-900">Cuenta pendiente de aprobación</h1>
        <p className="mt-2 text-sm text-slate-500">Un Administrador tiene que aprobar tu cuenta antes de que puedas usar el sistema. Volvé a ingresar más tarde.</p>
        <button onClick={() => signOut(auth)} className="mt-5 text-sm text-teal-700 hover:underline">Cerrar sesión</button>
      </div>
    </main>
  );
}

function Aprobaciones() {
  const [lista, setLista] = useState([]);
  useEffect(() => onSnapshot(query(collection(db, 'usuarios'), where('activo', '==', false)), (s) => setLista(s.docs.map((d) => ({ id: d.id, ...d.data() })))), []);
  if (lista.length === 0) return <Estado texto="No hay cuentas pendientes de aprobación." />;
  return (
    <div className="rounded-lg border border-slate-200 bg-white">
      <p className="border-b border-slate-200 p-4 text-sm font-medium">Cuentas pendientes de aprobación</p>
      {lista.map((u) => (
        <div key={u.id} className="flex items-center justify-between gap-3 border-b border-slate-100 p-4 last:border-0">
          <div><p className="text-sm font-medium">{u.nombre}</p><p className="text-xs text-slate-500">{u.email}</p></div>
          <button onClick={() => updateDoc(doc(db, 'usuarios', u.id), { activo: true })} className="rounded bg-teal-700 px-3 py-1.5 text-sm text-white hover:bg-teal-800">Aprobar</button>
        </div>
      ))}
    </div>
  );
}

export default function App() {
  const [usuario, setUsuario] = useState(undefined);
  const [perfil, setPerfil] = useState(undefined);
  const [modulo, setModulo] = useState('panel');
  const [menu, setMenu] = useState(false);
  useEffect(() => onAuthStateChanged(auth, setUsuario), []);
  useEffect(() => {
    if (!usuario) { setPerfil(undefined); return undefined; }
    return onSnapshot(doc(db, 'usuarios', usuario.uid), (s) => setPerfil(s.exists() ? s.data() : null), () => setPerfil(null));
  }, [usuario]);

  if (usuario === undefined || (usuario && perfil === undefined)) return <p className="p-6 text-slate-500">Cargando…</p>;
  if (!usuario) return <Login />;
  if (!perfil?.activo) return <Pendiente />;

  const actual = MODULOS.find((m) => m.id === modulo);
  const esAdmin = perfil.rol === 'admin';
  return (
    <div className="min-h-screen bg-slate-100 font-sans text-slate-900 md:flex">
      <button onClick={() => setMenu(!menu)} className="m-2 rounded bg-slate-800 px-3 py-2 text-white md:hidden">Menú</button>
      <aside className={`${menu ? 'block' : 'hidden'} w-full shrink-0 bg-slate-900 p-3 text-slate-200 md:block md:w-60`}>
        <p className="px-2 py-3 font-semibold text-white">Logística Municipal</p>
        <nav className="space-y-1">
          {MODULOS.map((m) => (
            <button key={m.id} onClick={() => { setModulo(m.id); setMenu(false); }}
              className={`block w-full rounded px-3 py-2 text-left text-sm ${m.id === modulo ? 'bg-teal-700 text-white' : 'hover:bg-slate-800'}`}>{m.nombre}</button>
          ))}
        </nav>
        <p className="mt-6 px-3 text-xs text-slate-400">{perfil.nombre}</p>
        <button onClick={() => signOut(auth)} className="px-3 text-sm text-slate-400 hover:text-white">Cerrar sesión</button>
      </aside>
      <main className="flex-1 p-4 md:p-8">
        <h1 className="mb-4 text-2xl font-semibold">{actual.nombre}</h1>
        {modulo === 'panel' ? <Panel /> : modulo === 'combustible' ? <Combustible /> : modulo === 'admin' && esAdmin ? <Aprobaciones /> : <Estado texto={actual.vacio} />}
      </main>
    </div>
  );
}
