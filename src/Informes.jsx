import { useMemo, useState } from 'react';
import { useConfig, useTodo } from './datos.js';
import { armarResumen } from './calculos/resumen.js';
import { armarInforme } from './calculos/informe.js';
import { AREAS } from './calculos/indicadores.js';
import { periodoAnterior } from './calculos/util.js';
import { Aviso, Estado, SelectorPeriodo, hoy, usePeriodo } from './componentes/ui.jsx';

export default function Informes() {
  const { datos, error } = useTodo();
  const { metas, ponderaciones } = useConfig();
  const [est, setEst, periodo] = usePeriodo();
  const [area, setArea] = useState('todas');
  const [aviso, setAviso] = useState('');
  const h = hoy();
  const secciones = useMemo(() => {
    const actual = armarResumen(datos, periodo, h, metas, ponderaciones);
    const anterior = armarResumen(datos, periodoAnterior(periodo), h, metas, ponderaciones);
    return armarInforme(actual, anterior, metas, area);
  }, [datos, periodo, h, metas, ponderaciones, area]);
  const hayDatos = Object.values(datos).some((l) => l.some((x) => !x.anulada));
  const titulo = `Informe de gestión logística — ${periodo.etiqueta}${area === 'todas' ? '' : ` — ${AREAS.find((a) => a.id === area).nombre}`}`;

  const exportar = async (tipo) => {
    setAviso('');
    try {
      const m = await import('./exportar.js');
      if (tipo === 'pdf') m.informePDF(titulo, `Generado el ${h.split('-').reverse().join('/')}. Datos reales registrados en el sistema.`, secciones);
      else m.informeExcel(`informe-${periodo.etiqueta.replace(/\s+/g, '-')}`, secciones);
    } catch (err) { setAviso(`No se pudo generar el archivo. (${err?.message || 'error'})`); }
  };

  return (
    <>
      {error && <Aviso>{error}</Aviso>}
      {aviso && <Aviso>{aviso}</Aviso>}
      <div className="flex flex-wrap items-end gap-x-6">
        <SelectorPeriodo estado={est} setEstado={setEst} />
        <label className="mb-4 block text-sm text-slate-700">Área
          <select value={area} onChange={(e) => setArea(e.target.value)} className="ml-2 rounded border border-slate-300 p-1.5">
            <option value="todas">Todas</option>{AREAS.map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}
          </select>
        </label>
      </div>
      <div className="mb-4 flex flex-wrap gap-3">
        <button type="button" onClick={() => exportar('pdf')} className="rounded bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800">Descargar PDF</button>
        <button type="button" onClick={() => exportar('xlsx')} className="rounded border border-slate-300 bg-white px-4 py-2 text-sm text-slate-700 hover:bg-slate-50">Descargar Excel</button>
      </div>
      <p className="mb-4 text-xs text-slate-500">«Sin datos» significa que no hay información registrada: no es lo mismo que un resultado cero. Un 0 es un resultado real. Los objetivos son las metas de Administración.</p>
      {!hayDatos ? <Estado texto="Los informes estarán disponibles cuando haya datos registrados." /> : (
        <div className="space-y-6">
          <h2 className="text-lg font-semibold">{titulo}</h2>
          {secciones.map((s) => (
            <section key={s.titulo} className="rounded-lg border border-slate-200 bg-white p-4">
              <h3 className="font-medium">{s.titulo}</h3>
              {s.nota && <p className="mb-2 mt-1 text-xs text-slate-500">{s.nota}</p>}
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="text-slate-600"><tr>{s.columnas.map((c) => <th key={c} className="py-1 pr-4 font-medium">{c}</th>)}</tr></thead>
                  <tbody>
                    {s.filas.map((f, i) => (
                      <tr key={i} className="border-t border-slate-100">{f.map((c, j) => <td key={j} className={`py-1 pr-4 ${c === 'Sin datos' ? 'text-slate-400' : ''}`}>{c}</td>)}</tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
