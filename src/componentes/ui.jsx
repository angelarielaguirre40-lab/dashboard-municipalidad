import { useMemo, useState } from 'react';
import { periodoAnio, periodoMes, periodoTrimestre } from '../calculos/util.js';

export const ars = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' });
export const num = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 });
export const fechaAr = (iso) => (iso ? iso.split('-').reverse().join('/') : '—');
export const hoy = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
export const horaAhora = () => new Date().toTimeString().slice(0, 5);
export const pct = (n) => (n === null || n === undefined ? null : `${num.format(n)} %`);

export const Estado = ({ texto }) => (
  <div className="rounded-lg border border-dashed border-slate-300 bg-white p-10 text-center text-slate-500">{texto}</div>
);

// Tarjeta de indicador: sin dato muestra "Sin datos suficientes", nunca un cero inventado.
export const Tarjeta = ({ titulo, valor, nota, sinDato = 'Sin datos suficientes' }) => (
  <div className="rounded-lg border border-slate-200 bg-white p-4">
    <p className="text-sm text-slate-500">{titulo}</p>
    <p className={`mt-2 text-lg font-semibold ${valor ? 'text-slate-900' : 'text-slate-400'}`}>{valor || sinDato}</p>
    {nota && <p className="mt-1 text-xs text-slate-500">{nota}</p>}
  </div>
);

const COLORES = { verde: 'bg-green-100 text-green-800', amarillo: 'bg-amber-100 text-amber-800', rojo: 'bg-red-100 text-red-800', gris: 'bg-slate-100 text-slate-500' };
const TEXTOS = { verde: 'En meta', amarillo: 'Desvío moderado', rojo: 'Desvío crítico', gris: 'Sin datos' };
export const Semaforo = ({ estado }) => (
  <span className={`inline-block rounded px-2 py-0.5 text-xs font-medium ${COLORES[estado] || COLORES.gris}`}>{TEXTOS[estado] || TEXTOS.gris}</span>
);

export const Aviso = ({ children, tipo = 'error' }) => (
  <div role="alert" className={`mb-4 rounded-lg border p-4 text-sm ${tipo === 'error' ? 'border-red-200 bg-red-50 text-red-800' : 'border-amber-200 bg-amber-50 text-amber-900'}`}>{children}</div>
);

export const SelectorMes = ({ mes, setMes }) => (
  <label className="mb-4 block text-sm text-slate-700">Mes
    <input type="month" value={mes} onChange={(e) => setMes(e.target.value || hoy().slice(0, 7))} className="ml-2 rounded border border-slate-300 p-1.5" />
  </label>
);

// Selector de período (mes, trimestre o año) para el Panel y los Informes.
export function usePeriodo() {
  const h = hoy();
  const [s, setS] = useState({ tipo: 'mes', mes: h.slice(0, 7), anio: h.slice(0, 4), trimestre: String(Math.floor((Number(h.slice(5, 7)) - 1) / 3) + 1) });
  const periodo = useMemo(() => {
    const anio = Number(s.anio) || Number(h.slice(0, 4));
    if (s.tipo === 'mes') return periodoMes(s.mes || h.slice(0, 7));
    if (s.tipo === 'trimestre') return periodoTrimestre(anio, Number(s.trimestre));
    return periodoAnio(anio);
  }, [s, h]);
  return [s, setS, periodo];
}

export function SelectorPeriodo({ estado, setEstado }) {
  const cambiar = (k) => (e) => setEstado({ ...estado, [k]: e.target.value });
  const c = 'ml-2 rounded border border-slate-300 p-1.5';
  return (
    <div className="mb-4 flex flex-wrap items-center gap-4 text-sm text-slate-700">
      <label>Período
        <select value={estado.tipo} onChange={cambiar('tipo')} className={c}>
          <option value="mes">Mes</option><option value="trimestre">Trimestre</option><option value="anio">Año</option>
        </select>
      </label>
      {estado.tipo === 'mes' && <label>Mes<input type="month" value={estado.mes} onChange={cambiar('mes')} className={c} /></label>}
      {estado.tipo !== 'mes' && <label>Año<input type="number" min="2000" max="2100" value={estado.anio} onChange={cambiar('anio')} className={`${c} w-24`} /></label>}
      {estado.tipo === 'trimestre' && (
        <label>Trimestre
          <select value={estado.trimestre} onChange={cambiar('trimestre')} className={c}>{[1, 2, 3, 4].map((t) => <option key={t} value={t}>{t}.º</option>)}</select>
        </label>
      )}
    </div>
  );
}
