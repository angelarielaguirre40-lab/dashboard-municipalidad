import { useState } from 'react';
import { alta, editar, useColeccion } from './datos.js';
import { ESTADOS_SOL, PRIORIDADES, estaVencida, fechaLimiteDefecto, resumenSolicitudes } from './calculos/solicitudes.js';
import { periodoMes } from './calculos/util.js';
import Registros from './componentes/Registros.jsx';
import { Aviso, SelectorMes, Tarjeta, fechaAr, hoy, num } from './componentes/ui.jsx';

const TIPOS = ['Servicio de transporte', 'Entrega de materiales', 'Mantenimiento', 'Otro'];

export default function Solicitudes({ perfil }) {
  const s = useColeccion('solicitudes');
  const [mes, setMes] = useState(hoy().slice(0, 7));
  const r = resumenSolicitudes(s.datos, periodoMes(mes), hoy());

  const campos = [
    { k: 'dependencia', label: 'Dependencia solicitante', req: true, sug: true },
    { k: 'fechaRecepcion', label: 'Fecha de recepción', tipo: 'date', req: true, defecto: hoy() },
    { k: 'tipo', label: 'Tipo', tipo: 'select', opciones: TIPOS, req: true },
    { k: 'prioridad', label: 'Prioridad', tipo: 'select', opciones: PRIORIDADES, req: true, defecto: 'Media' },
    { k: 'estado', label: 'Estado', tipo: 'select', opciones: ESTADOS_SOL, req: true, defecto: 'Recibida' },
    { k: 'encargado', label: 'Responsable', req: true, sug: true },
    { k: 'fechaLimite', label: 'Fecha límite (si queda vacía, se calcula por prioridad)', tipo: 'date' },
    { k: 'fechaPrimeraRespuesta', label: 'Fecha de primera respuesta', tipo: 'date' },
    { k: 'fechaResolucion', label: 'Fecha de resolución', tipo: 'date', req: (f) => f.estado === 'Resuelta' },
    { k: 'descripcion', label: 'Descripción', tipo: 'textarea', req: true, ancho: true },
    { k: 'nota', label: 'Nota de seguimiento (queda en el historial)', soloFormulario: true, ancho: true },
    { k: 'observaciones', label: 'Observaciones', tipo: 'textarea', ancho: true },
  ];
  const validar = (f) => {
    if (f.fechaPrimeraRespuesta && f.fechaPrimeraRespuesta < f.fechaRecepcion) return 'La primera respuesta no puede ser anterior a la recepción.';
    if (f.fechaResolucion && f.fechaResolucion < f.fechaRecepcion) return 'La resolución no puede ser anterior a la recepción.';
    if (f.estado === 'Resuelta' && !f.fechaResolucion) return 'Una solicitud resuelta necesita su fecha de resolución.';
    return null;
  };
  const columnas = [
    { h: 'N.º', f: (x) => x.numero }, { h: 'Recibida', f: (x) => fechaAr(x.fechaRecepcion) }, { h: 'Dependencia', f: (x) => x.dependencia },
    { h: 'Tipo', f: (x) => x.tipo }, { h: 'Prioridad', f: (x) => x.prioridad }, { h: 'Responsable', f: (x) => x.encargado },
    { h: 'Límite', f: (x) => fechaAr(x.fechaLimite) },
    { h: 'Estado', f: (x) => (estaVencida(x, hoy()) ? <span>{x.estado} <span className="rounded bg-red-100 px-2 py-0.5 text-xs font-medium text-red-800">Vencida</span></span> : x.estado) },
  ];

  const guardar = async (f, datos, fila, editId) => {
    const fechaLimite = datos.fechaLimite || fechaLimiteDefecto(datos.fechaRecepcion, datos.prioridad);
    const nota = (f.nota || '').trim();
    const ahora = new Date().toISOString();
    if (editId) {
      const historial = [...(fila.historial || [])];
      if (fila.estado !== datos.estado || nota) historial.push({ fecha: ahora, estado: datos.estado, por: perfil.nombre, nota: nota || `Cambio de estado a ${datos.estado}` });
      await editar('solicitudes', editId, { ...datos, fechaLimite, historial });
    } else {
      const numero = s.datos.reduce((mx, x) => Math.max(mx, x.numero || 0), 0) + 1;
      await alta('solicitudes', { ...datos, numero, fechaLimite, historial: [{ fecha: ahora, estado: datos.estado, por: perfil.nombre, nota: nota || 'Solicitud registrada' }] }, perfil);
    }
  };
  const detalle = (x) => (
    <div>
      <p className="mb-1 font-medium">Historial de seguimiento</p>
      {(x.historial || []).length === 0 ? <p>Sin movimientos registrados.</p> : (
        <ul className="list-disc pl-5">
          {x.historial.map((h, i) => <li key={i}>{new Date(h.fecha).toLocaleString('es-AR')} — {h.estado}: {h.nota} ({h.por})</li>)}
        </ul>
      )}
      {x.descripcion && <p className="mt-2 text-slate-500">Descripción: {x.descripcion}</p>}
    </div>
  );

  return (
    <>
      {s.error && <Aviso>{s.error}</Aviso>}
      <SelectorMes mes={mes} setMes={setMes} />
      <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Tarjeta titulo="Recibidas" valor={r.recibidas > 0 && String(r.recibidas)} />
        <Tarjeta titulo="Resueltas" valor={r.recibidas > 0 && String(r.resueltas)} />
        <Tarjeta titulo="Tasa de resolución" valor={r.tasaResolucion !== null && `${num.format(r.tasaResolucion)} %`} nota="Resueltas ÷ recibidas del mes" />
        <Tarjeta titulo="Tiempo promedio de respuesta" valor={r.tiempoRespuestaDias !== null && `${num.format(r.tiempoRespuestaDias)} días`} />
        <Tarjeta titulo="Pendientes vencidas" valor={s.datos.some((x) => !x.anulada) && String(r.vencidas)} nota="Estado actual, de todos los meses" />
      </div>
      <Registros
        col="solicitudes" perfil={perfil} filas={s.datos} campos={campos} columnas={columnas} titulo="Registrar una solicitud" singular="la solicitud"
        vacio="No hay solicitudes registradas en este mes." fechaDe={(x) => x.fechaRecepcion} mes={mes} etiqueta={(x) => `N.º ${x.numero}`}
        validar={validar} guardar={guardar} detalle={detalle} filtroEstado={{ campo: 'estado', opciones: ESTADOS_SOL }}
        placeholderBuscar="Dependencia, tipo, responsable, N.º…"
      />
    </>
  );
}
