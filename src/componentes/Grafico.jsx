import { useEffect, useRef } from 'react';
import Chart from 'chart.js/auto';

const COLORES = ['#0f766e', '#475569', '#d97706', '#0284c7'];

// Gráfico de línea o barras. Sin datos muestra un mensaje explicativo; nunca estadísticas inventadas.
// series: [{ nombre, datos: [número | null] }]
export default function Grafico({ titulo, tipo = 'line', etiquetas, series, moneda = false }) {
  const ref = useRef(null);
  const hayDatos = series.some((s) => s.datos.some((v) => v !== null && v !== undefined && v !== 0));
  const clave = JSON.stringify([tipo, etiquetas, series, moneda]);

  useEffect(() => {
    if (!hayDatos || !ref.current) return undefined;
    const grafico = new Chart(ref.current, {
      type: tipo,
      data: {
        labels: etiquetas,
        datasets: series.map((s, i) => ({
          label: s.nombre, data: s.datos, borderColor: COLORES[i % COLORES.length], backgroundColor: COLORES[i % COLORES.length],
          tension: 0.25, spanGaps: false,
        })),
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: series.length > 1 }, tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${moneda ? new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' }).format(c.parsed.y) : new Intl.NumberFormat('es-AR').format(c.parsed.y)}` } } },
        scales: { y: { beginAtZero: true } },
      },
    });
    return () => grafico.destroy();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave]);

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <p className="mb-2 text-sm font-medium text-slate-700">{titulo}</p>
      {hayDatos ? <div className="h-56"><canvas ref={ref} /></div> : <p className="py-10 text-center text-sm text-slate-500">Sin datos para graficar en este período.</p>}
    </div>
  );
}
