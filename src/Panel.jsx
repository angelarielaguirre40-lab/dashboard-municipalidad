import { useMemo, useState } from 'react';
import { useConfig, useTodo } from './datos.js';
import { armarResumen } from './calculos/resumen.js';
import { calcularAlertas } from './calculos/alertas.js';
import { agruparPor } from './calculos/transporte.js';
import { MESES, mesesDe, periodoAnterior, periodoMes } from './calculos/util.js';
import Grafico from './componentes/Grafico.jsx';
import { Aviso, Estado, Semaforo, SelectorPeriodo, Tarjeta, ars, hoy, num, usePeriodo } from './componentes/ui.jsx';
import { formatos } from './calculos/informe.js';

export default function Panel() {
  const { datos, error } = useTodo();
  const { metas, ponderaciones } = useConfig();
  const [est, setEst, periodo] = usePeriodo();
  const [dep, setDep] = useState('');

  const dependencias = useMemo(() => [...new Set([...datos.viajes, ...datos.distribuciones, ...datos.solicitudes].filter((x) => !x.anulada).map((x) => x.dependencia).filter(Boolean))].sort(), [datos]);
  const filtrados = useMemo(() => {
    if (!dep) return datos;
    const por = (l) => l.filter((x) => x.dependencia === dep);
    return { ...datos, viajes: por(datos.viajes), distribuciones: por(datos.distribuciones), solicitudes: por(datos.solicitudes) };
  }, [datos, dep]);

  const h = hoy();
  const r = useMemo(() => armarResumen(filtrados, periodo, h, metas, ponderaciones), [filtrados, periodo, h, metas, ponderaciones]);
  const ant = useMemo(() => armarResumen(filtrados, periodoAnterior(periodo), h, metas, ponderaciones), [filtrados, periodo, h, metas, ponderaciones]);
  const alertas = useMemo(() => calcularAlertas(datos, h), [datos, h]);

  // Evolución de los últimos 6 meses que terminan en el fin del período elegido.
  const ult = periodo.hasta.slice(0, 7);
  const meses = useMemo(() => {
    const lista = mesesDe({ desde: `${Number(ult.slice(0, 4)) - 1}-01-01`, hasta: `${ult}-28` }).filter((m) => m <= ult).slice(-6);
    return lista.map((m) => ({ m, r: armarResumen(filtrados, periodoMes(m), h, metas, ponderaciones) }));
  }, [filtrados, ult, h, metas, ponderaciones]);
  const etiquetas = meses.map((x) => `${MESES[Number(x.m.slice(5, 7)) - 1].slice(0, 3)} ${x.m.slice(2, 4)}`);
  const porDep = agruparPor(filtrados.viajes.filter((v) => v.fecha >= periodo.desde && v.fecha <= periodo.hasta), 'dependencia');
  const cuenta = (area, v) => (r.registros[area] > 0 ? v : null);

  const k = r.costos;
  const ic = r.icgl;
  return (
    <>
      {error && <Aviso>{error}</Aviso>}
      <div className="flex flex-wrap items-end gap-x-6">
        <SelectorPeriodo estado={est} setEstado={setEst} />
        <label className="mb-4 block text-sm text-slate-700">Dependencia
          <select value={dep} onChange={(e) => setDep(e.target.value)} className="ml-2 rounded border border-slate-300 p-1.5">
            <option value="">Todas</option>{dependencias.map((x) => <option key={x}>{x}</option>)}
          </select>
        </label>
      </div>
      <p className="-mt-2 mb-4 text-xs text-slate-500">Período: {periodo.etiqueta}. El filtro por dependencia afecta a Transporte, Distribución y Solicitudes.</p>

      <div className="mb-4 rounded-lg border border-slate-200 bg-white p-4">
        <p className="text-sm text-slate-500">Índice de Cumplimiento de la Gestión Logística (ICGL)</p>
        <p className={`mt-2 text-2xl font-semibold ${ic.valor === null ? 'text-slate-400' : 'text-slate-900'}`}>
          {ic.valor === null ? 'No disponible' : `${num.format(ic.valor)} %`}
          {ic.estado === 'parcial' && <span className="ml-2 rounded bg-amber-100 px-2 py-0.5 align-middle text-xs font-medium text-amber-800">Incompleto</span>}
        </p>
        <p className="mt-1 text-xs text-slate-500">Cobertura de información: {ic.cobertura} de {ic.total} áreas{ic.estado === 'parcial' ? '. Se calcula solo con las áreas que tienen datos.' : ''}</p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-slate-600"><tr>{['Área', 'Ponderación', 'Cumplimiento', 'Aporte'].map((x) => <th key={x} className="py-1 pr-4 font-medium">{x}</th>)}</tr></thead>
            <tbody>
              {ic.aportes.map((a) => (
                <tr key={a.area} className="border-t border-slate-100">
                  <td className="py-1 pr-4">{a.nombre}</td><td className="py-1 pr-4">{a.ponderacion} %</td>
                  <td className={`py-1 pr-4 ${a.cumplimiento === null ? 'text-slate-400' : ''}`}>{a.cumplimiento === null ? 'Sin datos' : `${num.format(a.cumplimiento * 100)} %`}</td>
                  <td className={`py-1 pr-4 ${a.aporte == null ? 'text-slate-400' : ''}`}>{a.aporte == null ? 'Sin datos' : `${num.format(a.aporte)} pts`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Tarjeta titulo="Viajes realizados" valor={cuenta('transporte', r.transporte.realizados) !== null && String(r.transporte.realizados)} />
        <Tarjeta titulo="Kilómetros recorridos" valor={r.transporte.km !== null && `${num.format(r.transporte.km)} km`} />
        <Tarjeta titulo="Consumo de combustible" valor={r.combustible.litros !== null && `${num.format(r.combustible.litros)} L`} />
        <Tarjeta titulo="Gasto de combustible" valor={r.combustible.gastoReal !== null && ars.format(r.combustible.gastoReal)} nota="Todas las cargas del período" />
        <Tarjeta titulo="Costo por km" valor={r.combustible.costo.estado === 'ok' && `${ars.format(r.combustible.costo.costoPorKm)}/km`} nota={r.combustible.costo.estado === 'ok' ? 'Solo combustible' : r.combustible.costo.motivo} />
        <Tarjeta titulo="Costo total operativo" valor={k.total > 0 && ars.format(k.total)} nota={k.total > 0 ? (k.parcial ? `Parcial: falta ${k.faltantes.join(' y ')}` : 'Combustible + mantenimiento + sueldo') : undefined} />
        <Tarjeta titulo="Costos de mantenimiento" valor={r.mantenimiento.costoTotal !== null && ars.format(r.mantenimiento.costoTotal)} />
        <Tarjeta titulo="Valor del inventario" valor={r.inventario.valorTotal !== null && ars.format(r.inventario.valorTotal)} />
        <Tarjeta titulo="Productos con stock crítico" valor={r.inventario.productos > 0 && String(r.inventario.criticos)} />
        <Tarjeta titulo="Solicitudes recibidas" valor={cuenta('solicitudes', r.solicitudes.recibidas) !== null && String(r.solicitudes.recibidas)} />
        <Tarjeta titulo="Solicitudes resueltas" valor={cuenta('solicitudes', r.solicitudes.resueltas) !== null && String(r.solicitudes.resueltas)} />
        <Tarjeta titulo="Cumplimiento de entregas" valor={r.distribucion.aTiempo !== null && `${num.format(r.distribucion.aTiempo)} % a tiempo`} nota={r.distribucion.completas !== null ? `${num.format(r.distribucion.completas)} % completas` : undefined} />
      </div>

      <h2 className="mb-2 text-lg font-semibold">Indicadores y metas</h2>
      <div className="mb-6 overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-slate-600"><tr>{['Indicador', 'Resultado', 'Meta', 'Semáforo', 'Meta'].map((x, i) => <th key={`${x}${i}`} className="p-3 font-medium">{x}</th>)}</tr></thead>
          <tbody>
            {Object.entries(metas).map(([key, m]) => (
              <tr key={key} className="border-t border-slate-100">
                <td className="p-3">{m.nombre}</td>
                <td className={`p-3 ${r.valores[key] === null ? 'text-slate-400' : ''}`}>{r.valores[key] === null ? 'Sin datos suficientes' : m.unidad === '%' ? formatos.pct(r.valores[key]) : num.format(r.valores[key])}</td>
                <td className="p-3">{m.mayorEsMejor ? '≥' : '≤'} {num.format(m.meta)}{m.unidad && ` ${m.unidad}`}</td>
                <td className="p-3"><Semaforo estado={r.semaforos[key]} /></td>
                <td className="p-3 text-xs text-slate-500">{m.validada ? `Validada por ${m.validadaPor}` : 'Sugerida, sin validar'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2 className="mb-2 text-lg font-semibold">Alertas</h2>
      {alertas.length === 0 ? <div className="mb-6"><Estado texto="No hay alertas activas." /></div> : (
        <ul className="mb-6 space-y-2">
          {alertas.map((a) => (
            <li key={a.id} className={`rounded-lg border p-3 text-sm ${a.nivel === 'rojo' ? 'border-red-200 bg-red-50 text-red-800' : 'border-amber-200 bg-amber-50 text-amber-900'}`}>
              <span className="mr-2 rounded bg-white/70 px-2 py-0.5 text-xs font-medium">{a.modulo}</span>{a.texto}
            </li>
          ))}
        </ul>
      )}

      <h2 className="mb-2 text-lg font-semibold">Gráficos</h2>
      <div className="grid gap-3 lg:grid-cols-2">
        <Grafico titulo="Evolución mensual: viajes y solicitudes recibidas" etiquetas={etiquetas}
          series={[{ nombre: 'Viajes realizados', datos: meses.map((x) => (x.r.registros.transporte ? x.r.transporte.realizados : null)) }, { nombre: 'Solicitudes recibidas', datos: meses.map((x) => (x.r.registros.solicitudes ? x.r.solicitudes.recibidas : null)) }]} />
        <Grafico titulo="Evolución mensual: gasto de combustible y costo de mantenimiento" tipo="bar" moneda etiquetas={etiquetas}
          series={[{ nombre: 'Combustible', datos: meses.map((x) => x.r.combustible.gastoReal) }, { nombre: 'Mantenimiento', datos: meses.map((x) => x.r.mantenimiento.costoTotal) }]} />
        <Grafico titulo={`Comparación: ${periodo.etiqueta} y período anterior (gasto en ARS)`} tipo="bar" moneda etiquetas={['Período anterior', periodo.etiqueta]}
          series={[{ nombre: 'Combustible', datos: [ant.combustible.gastoReal, r.combustible.gastoReal] }, { nombre: 'Mantenimiento', datos: [ant.mantenimiento.costoTotal, r.mantenimiento.costoTotal] }]} />
        <Grafico titulo="Viajes realizados por dependencia" tipo="bar" etiquetas={porDep.map((x) => x.clave)} series={[{ nombre: 'Viajes', datos: porDep.map((x) => x.viajes) }]} />
      </div>
    </>
  );
}
