import { useMemo, useState } from 'react';
import { alta, editar, useColeccion } from './datos.js';
import { ESTADOS_MANT, SISTEMAS, estadoPlanes, fechaImputacion, resumenMantenimiento } from './calculos/mantenimiento.js';
import { periodoMes } from './calculos/util.js';
import Registros from './componentes/Registros.jsx';
import { Aviso, SelectorMes, Tarjeta, ars, fechaAr, hoy, num } from './componentes/ui.jsx';

const COLOR_PLAN = { Vencido: 'bg-red-100 text-red-800', 'Por vencer': 'bg-amber-100 text-amber-800', 'Al día': 'bg-green-100 text-green-800', Programado: 'bg-sky-100 text-sky-800' };

export default function Mantenimiento({ perfil }) {
  const m = useColeccion('mantenimientos');
  const p = useColeccion('planes');
  const [mes, setMes] = useState(hoy().slice(0, 7));
  const r = resumenMantenimiento(m.datos, periodoMes(mes), hoy());
  const estados = useMemo(() => estadoPlanes(p.datos, m.datos, hoy()), [p.datos, m.datos]);
  const porPlan = new Map(estados.map((e) => [e.plan.id, e]));
  const planesVig = p.datos.filter((x) => !x.anulada);

  const campos = [
    { k: 'tipo', label: 'Tipo', tipo: 'select', opciones: ['Preventivo', 'Correctivo'], req: true, defecto: 'Correctivo' },
    { k: 'unidad', label: 'Unidad (patente o nombre)', req: true, sug: true },
    { k: 'planId', label: 'Plan preventivo', tipo: 'select', si: (f) => f.tipo === 'Preventivo', opciones: planesVig.map((x) => ({ valor: x.id, etiqueta: x.descripcion })) },
    { k: 'sistema', label: 'Sistema afectado', tipo: 'select', opciones: SISTEMAS },
    { k: 'estado', label: 'Estado', tipo: 'select', opciones: ESTADOS_MANT, req: true, defecto: 'Programado' },
    { k: 'fechaSolicitud', label: 'Fecha de solicitud', tipo: 'date', req: true, defecto: hoy() },
    { k: 'fechaProgramada', label: 'Fecha programada', tipo: 'date', si: (f) => f.tipo === 'Preventivo', req: (f) => f.tipo === 'Preventivo' },
    { k: 'fechaInicio', label: 'Fecha de inicio', tipo: 'date' },
    { k: 'fechaFin', label: 'Fecha de finalización', tipo: 'date', req: (f) => f.estado === 'Finalizado' },
    { k: 'repuestos', label: 'Repuestos usados' },
    { k: 'costo', label: 'Costo total (ARS)', tipo: 'number', min: '0' },
    { k: 'encargado', label: 'Responsable del trabajo', req: true, sug: true },
    { k: 'descripcion', label: 'Descripción de la falla o tarea', tipo: 'textarea', req: true, ancho: true },
    { k: 'observaciones', label: 'Observaciones', tipo: 'textarea', ancho: true },
  ];
  const validar = (f) => {
    if (f.fechaInicio && f.fechaInicio < f.fechaSolicitud) return 'La fecha de inicio no puede ser anterior a la de solicitud.';
    if (f.fechaInicio && f.fechaFin && f.fechaFin < f.fechaInicio) return 'La fecha de finalización no puede ser anterior a la de inicio.';
    if (f.estado === 'Finalizado' && !f.fechaFin) return 'Un mantenimiento finalizado necesita su fecha de finalización.';
    if (f.costo !== '' && !(Number(f.costo) >= 0)) return 'El costo debe ser un número mayor o igual a cero.';
    return null;
  };
  const columnas = [
    { h: 'Tipo', f: (x) => x.tipo }, { h: 'Unidad', f: (x) => x.unidad }, { h: 'Descripción', f: (x) => x.descripcion },
    { h: 'Solicitud', f: (x) => fechaAr(x.fechaSolicitud) }, { h: 'Programada', f: (x) => fechaAr(x.fechaProgramada) },
    { h: 'Finalización', f: (x) => fechaAr(x.fechaFin) }, { h: 'Costo', f: (x) => (x.costo == null ? '—' : ars.format(x.costo)) },
    { h: 'Responsable', f: (x) => x.encargado }, { h: 'Estado', f: (x) => x.estado },
  ];

  const camposPlan = [
    { k: 'descripcion', label: 'Qué se hace (por ejemplo, cambio de aceite)', req: true, sug: true },
    { k: 'unidad', label: 'Unidad', sug: true },
    { k: 'intervaloDias', label: 'Se repite cada (días)', tipo: 'number', min: '1', step: '1', req: true },
    { k: 'fechaInicio', label: 'Cuenta desde', tipo: 'date', req: true, defecto: hoy() },
  ];
  const columnasPlan = [
    { h: 'Plan', f: (x) => x.descripcion }, { h: 'Cada', f: (x) => `${x.intervaloDias} días` },
    { h: 'Última realización', f: (x) => fechaAr(porPlan.get(x.id)?.ultima) }, { h: 'Próximo vencimiento', f: (x) => fechaAr(porPlan.get(x.id)?.vence) },
    { h: 'Estado', f: (x) => { const e = porPlan.get(x.id)?.estado; return e ? <span className={`rounded px-2 py-0.5 text-xs font-medium ${COLOR_PLAN[e]}`}>{e}</span> : '—'; } },
  ];

  return (
    <>
      {(m.error || p.error) && <Aviso>{m.error || p.error}</Aviso>}
      <SelectorMes mes={mes} setMes={setMes} />
      <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <Tarjeta titulo="Preventivos y correctivos" valor={r.preventivos + r.correctivos > 0 && `${r.preventivos} preventivos · ${r.correctivos} correctivos`} />
        <Tarjeta titulo="Costo total de mantenimiento" valor={r.costoTotal !== null && ars.format(r.costoTotal)} nota="Fuera del costo por km; entra en el costo total operativo" />
        <Tarjeta titulo="Cumplimiento preventivo" valor={r.cumplimientoPreventivo !== null && `${num.format(r.cumplimientoPreventivo)} %`} nota={r.preventivosVencidos ? `Sobre ${r.preventivosVencidos} preventivo(s) ya vencidos` : 'Se mide cuando hay preventivos con fecha vencida'} />
        <Tarjeta titulo="Tiempo promedio de reparación" valor={r.tiempoReparacionDias !== null && `${num.format(r.tiempoReparacionDias)} días`} nota="Correctivos finalizados, de inicio a finalización" />
        <Tarjeta titulo="Tasa de reincidencia" valor={r.reincidencia !== null && `${num.format(r.reincidencia)} %`} nota="Correctivos del mismo sistema repetidos en menos de 30 días" />
      </div>

      <h2 className="mb-3 text-lg font-semibold">Plan preventivo (por tiempo)</h2>
      <Registros
        col="planes" perfil={perfil} filas={p.datos} campos={camposPlan} columnas={columnasPlan} titulo="Crear un plan preventivo" singular="el plan"
        vacio="Todavía no hay planes preventivos. Creá uno para recibir avisos de vencimiento." etiqueta={(x) => x.descripcion}
        validar={(f) => (Number(f.intervaloDias) >= 1 && Number.isInteger(Number(f.intervaloDias)) ? null : 'El intervalo debe ser un número entero de días, mayor que cero.')}
      />

      <h2 className="mb-3 text-lg font-semibold">Mantenimientos</h2>
      <Registros
        col="mantenimientos" perfil={perfil} filas={m.datos} campos={campos} columnas={columnas} titulo="Registrar un mantenimiento" singular="el mantenimiento"
        vacio="No hay mantenimientos registrados en este mes." fechaDe={fechaImputacion} mes={mes} etiqueta={(x) => `del ${fechaAr(x.fechaSolicitud)}`}
        validar={validar} filtroEstado={{ campo: 'estado', opciones: ESTADOS_MANT }} placeholderBuscar="Unidad, descripción, responsable…"
        alCambiar={(k, v) => {
          if (k !== 'planId' || !v) return null;
          const e = porPlan.get(v);
          return e ? { fechaProgramada: e.vence, unidad: e.plan.unidad || '', descripcion: e.plan.descripcion } : null;
        }}
        guardar={async (f, datos, fila, editId) => {
          const d = { ...datos, planId: f.tipo === 'Preventivo' ? datos.planId || null : null, fechaProgramada: f.tipo === 'Preventivo' ? datos.fechaProgramada : null };
          if (editId) await editar('mantenimientos', editId, d); else await alta('mantenimientos', d, perfil);
        }}
      />
    </>
  );
}
