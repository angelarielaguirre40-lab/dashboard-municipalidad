// Exportaciones: comprobante de recepción en PDF, y informes en PDF y Excel.
// Se carga solo cuando se pide (para que la página inicial pese menos).
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';

const fechaAr = (iso) => (iso ? iso.split('-').reverse().join('/') : '-');
// jsPDF usa una tipografía básica: se cambian los símbolos que no tiene.
const limpio = (t) => String(t).replace(/≥/g, '>=').replace(/≤/g, '<=').replace(/—/g, '-').replace(/«|»/g, '"');

export function comprobantePDF(d) {
  const doc = new jsPDF();
  doc.setFontSize(16);
  doc.text('Comprobante de recepción de materiales', 14, 20);
  doc.setFontSize(11);
  doc.text(`Distribución N.º ${d.numero}`, 14, 30);
  doc.text(`Dependencia receptora: ${limpio(d.dependencia)}`, 14, 37);
  doc.text(`Fecha de solicitud: ${fechaAr(d.fechaSolicitud)}   Fecha comprometida: ${fechaAr(d.fechaComprometida)}`, 14, 44);
  doc.text(`Fecha de entrega: ${fechaAr(d.fechaEntrega)}`, 14, 51);
  autoTable(doc, {
    startY: 58, head: [['Código', 'Material', 'Solicitado', 'Entregado']],
    body: d.items.map((i) => [limpio(i.codigo), limpio(i.nombre), i.solicitada, i.entregada]), headStyles: { fillColor: [15, 118, 110] },
  });
  let y = doc.lastAutoTable.finalY + 12;
  doc.text(`Recibió: ${limpio(d.recibidoPor || '-')}`, 14, y);
  doc.text(`Firmado en pantalla el ${fechaAr(d.fechaEntrega)} a las ${d.firmaHora || '-'} h`, 14, y + 7);
  if (d.firma) doc.addImage(d.firma, 'PNG', 14, y + 12, 80, 32);
  y += 50;
  if (d.observaciones) doc.text(`Observaciones: ${limpio(d.observaciones)}`, 14, y);
  doc.save(`comprobante-distribucion-${d.numero}.pdf`);
}

export function informePDF(titulo, subtitulo, secciones) {
  const doc = new jsPDF({ orientation: 'landscape' });
  doc.setFontSize(16);
  doc.text(limpio(titulo), 14, 16);
  doc.setFontSize(10);
  doc.text(limpio(subtitulo), 14, 23);
  let y = 28;
  for (const s of secciones) {
    doc.setFontSize(12);
    doc.text(limpio(s.titulo), 14, y + 4);
    doc.setFontSize(9);
    const nota = doc.splitTextToSize(limpio(s.nota || ''), 260);
    doc.text(nota, 14, y + 10);
    autoTable(doc, { startY: y + 10 + nota.length * 4, head: [s.columnas.map(limpio)], body: s.filas.map((f) => f.map(limpio)), styles: { fontSize: 8 }, headStyles: { fillColor: [15, 118, 110] } });
    y = doc.lastAutoTable.finalY + 10;
    if (y > 180) { doc.addPage(); y = 16; }
  }
  doc.save('informe-logistica.pdf');
}

export function informeExcel(titulo, secciones) {
  const libro = XLSX.utils.book_new();
  secciones.forEach((s, i) => {
    const hoja = XLSX.utils.aoa_to_sheet([[s.titulo], [s.nota || ''], [], s.columnas, ...s.filas]);
    hoja['!cols'] = s.columnas.map((_, j) => ({ wch: j === 0 || j === 1 ? 44 : 22 }));
    XLSX.utils.book_append_sheet(libro, hoja, `${i + 1} ${s.titulo.replace(/[\\/?*[\]:()]/g, '').slice(0, 24)}`);
  });
  XLSX.writeFile(libro, `${titulo.replace(/[^\w-]+/g, '-')}.xlsx`);
}
