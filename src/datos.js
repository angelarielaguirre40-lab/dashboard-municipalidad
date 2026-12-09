// Lectura y escritura de datos en Firestore. Los registros no se borran: se anulan.
// Cada alta, edición y anulación guarda quién y cuándo.
import { useEffect, useState } from 'react';
import { addDoc, collection, doc, onSnapshot, orderBy, query, serverTimestamp, updateDoc } from 'firebase/firestore';
import { auth, db } from './firebase.js';
import { METAS_INICIALES, PONDERACIONES_INICIALES, combinarMetas } from './calculos/indicadores.js';

export const uid = () => auth.currentUser.uid;

export function useColeccion(nombre, orden = 'creado') {
  const [datos, setDatos] = useState([]);
  const [error, setError] = useState('');
  useEffect(() => onSnapshot(
    orden ? query(collection(db, nombre), orderBy(orden, 'desc')) : collection(db, nombre),
    (s) => setDatos(s.docs.map((d) => ({ id: d.id, ...d.data() }))),
    (err) => setError(`No se pudo leer «${nombre}». Revisá tu conexión. (Código técnico: ${err?.code || 'desconocido'})`),
  ), [nombre, orden]);
  return { datos, error };
}

export const alta = (col, datos, perfil) => addDoc(collection(db, col), {
  ...datos, responsable: perfil.nombre, creadoPor: uid(), anulada: false, creado: serverTimestamp(),
});
export const editar = (col, id, datos) => updateDoc(doc(db, col, id), { ...datos, modificadoPor: uid(), modificado: serverTimestamp() });
export const anular = (col, id) => updateDoc(doc(db, col, id), { anulada: true, anuladaPor: uid(), anuladaEn: serverTimestamp() });
export const registrarCambio = (tipo, detalle, perfil) => addDoc(collection(db, 'cambios'), {
  tipo, detalle, por: uid(), porNombre: perfil.nombre, en: serverTimestamp(),
});

// Metas y ponderaciones: se guardan en la colección «configuracion» (documentos «metas» y «ponderaciones»).
export function useConfig() {
  const [metasGuardadas, setMetas] = useState({});
  const [pondGuardada, setPond] = useState({});
  useEffect(() => onSnapshot(doc(db, 'configuracion', 'metas'), (s) => setMetas(s.exists() ? s.data().items || {} : {}), () => {}), []);
  useEffect(() => onSnapshot(doc(db, 'configuracion', 'ponderaciones'), (s) => setPond(s.exists() ? s.data().valores || {} : {}), () => {}), []);
  return { metas: combinarMetas(metasGuardadas), ponderaciones: { ...PONDERACIONES_INICIALES, ...pondGuardada }, metasBase: METAS_INICIALES };
}

// Todas las colecciones, para el Panel general y los Informes.
export function useTodo() {
  const r = {
    cargas: useColeccion('cargas', 'fecha'), viajes: useColeccion('viajes', 'fecha'), mantenimientos: useColeccion('mantenimientos'),
    planes: useColeccion('planes'), productos: useColeccion('productos'), movimientos: useColeccion('movimientos'),
    conteos: useColeccion('conteos'), distribuciones: useColeccion('distribuciones'), solicitudes: useColeccion('solicitudes'),
    sueldos: useColeccion('sueldos', null),
  };
  const datos = Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v.datos]));
  const error = Object.values(r).map((v) => v.error).filter(Boolean)[0] || '';
  return { datos, error };
}
