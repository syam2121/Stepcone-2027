// Lazy-loaded PDF generation helpers using jsPDF + jspdf-autotable.

export async function generateEventSummaryPdf(event, categoryLabel = '') {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 44;
  let y = 52;

  doc.setFillColor(11, 18, 33);
  doc.rect(0, 0, pageWidth, 88, 'F');
  doc.setTextColor(125, 176, 255);
  doc.setFontSize(10);
  doc.text(`STEPCONE 2027 · ${[categoryLabel, event.dept].filter(Boolean).join(' · ') || 'Event Guide'}`, margin, 34);
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(18);
  const titleLines = doc.splitTextToSize(String(event.name || 'Event Details').trim(), pageWidth - margin * 2);
  doc.text(titleLines, margin, 58);

  y = 114;
  doc.setTextColor(30, 41, 59);
  doc.setFontSize(11);

  const facts = [
    ['Registration Fee', /closed/i.test(String(event.registrationFee || '')) ? 'Registrations closed' : (event.registrationFee ? `Rs. ${event.registrationFee}${event.feeUnit ? ` (${event.feeUnit})` : ''}` : 'TBA')],
    ['Team Size', event.teamSize ? (Number(event.teamSize) === 1 ? 'Individual' : `Up to ${event.teamSize} members`) : 'TBA'],
    ['Venue', event.venue || 'GMRIT, Rajam'],
    ['Schedule / Time', [event.date, event.time, event.duration].filter(Boolean).join(' · ') || '29 – 30 Jan 2027'],
    ['1st Prize', event.firstPrize || 'TBA'],
    ['2nd Prize', event.secondPrize || 'TBA'],
  ];

  facts.forEach(([k, v]) => {
    doc.setFont(undefined, 'bold');
    doc.text(`${k}:`, margin, y);
    doc.setFont(undefined, 'normal');
    const valLines = doc.splitTextToSize(String(v), pageWidth - margin * 2 - 120);
    doc.text(valLines, margin + 120, y);
    y += Math.max(18, valLines.length * 14 + 4);
  });

  if (event.description) {
    y += 10;
    doc.setFont(undefined, 'bold');
    doc.setFontSize(12);
    doc.text('Overview', margin, y);
    y += 16;
    doc.setFont(undefined, 'normal');
    doc.setFontSize(10.5);
    const descLines = doc.splitTextToSize(String(event.description).trim(), pageWidth - margin * 2);
    descLines.forEach((line) => {
      if (y > 770) { doc.addPage(); y = 48; }
      doc.text(line, margin, y);
      y += 14;
    });
  }

  const guidelines = [
    ...(Array.isArray(event.eventGuidelines) ? event.eventGuidelines : []),
    ...(Array.isArray(event.guidelines) ? event.guidelines : []),
  ];
  if (guidelines.length > 0) {
    y += 12;
    if (y > 740) { doc.addPage(); y = 48; }
    doc.setFont(undefined, 'bold');
    doc.setFontSize(12);
    doc.text('Guidelines', margin, y);
    y += 16;
    doc.setFont(undefined, 'normal');
    doc.setFontSize(10.5);
    guidelines.forEach((g, idx) => {
      const lines = doc.splitTextToSize(`${idx + 1}. ${String(g).trim()}`, pageWidth - margin * 2);
      lines.forEach((line) => {
        if (y > 770) { doc.addPage(); y = 48; }
        doc.text(line, margin, y);
        y += 14;
      });
    });
  }

  const fileName = `${String(event.name || 'stepcone-event').replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '')}_Summary.pdf`;
  doc.save(fileName);
}

export async function generateTablePdf({ title, columns, rows, fileName = 'stepcone-report.pdf' }) {
  const { jsPDF } = await import('jspdf');
  const { default: autoTable } = await import('jspdf-autotable');
  const doc = new jsPDF({ orientation: columns.length > 5 ? 'landscape' : 'portrait', unit: 'pt', format: 'a4' });
  doc.setFontSize(15);
  doc.text(title || 'STEPCONE 2027 Report', 40, 40);
  autoTable(doc, {
    startY: 56,
    head: [columns],
    body: rows,
    styles: { fontSize: 8.5, cellPadding: 4 },
    headStyles: { fillColor: [37, 99, 235] },
  });
  doc.save(fileName);
}
