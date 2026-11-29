export const HOSPITAL_DETAILS = {
  name: 'MEDCARE HOSPITAL',
  address: 'Whitefield, Bengaluru',
  phone: '18000555422',
  email: 'admin@medora.local',
};

const toAsciiText = (value) => String(value ?? 'Not recorded')
  .normalize('NFKD')
  .replace(/[^\x20-\x7E]/g, '?');

const escapePdfText = (value) => toAsciiText(value)
  .replace(/\\/g, '\\\\')
  .replace(/\(/g, '\\(')
  .replace(/\)/g, '\\)');

const wrapText = (value, limit = 86) => {
  const words = toAsciiText(value).match(/\S+/g) || [];
  const lines = [];
  let line = '';
  words.forEach((word) => {
    while (word.length > limit) {
      if (line) {
        lines.push(line);
        line = '';
      }
      lines.push(word.slice(0, limit));
      word = word.slice(limit);
    }
    if (line && `${line} ${word}`.length > limit) {
      lines.push(line);
      line = word;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  });
  if (line) lines.push(line);
  return lines;
};

const formatDate = (value) => {
  if (!value) return 'Date not recorded';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? toAsciiText(value) : date.toLocaleString();
};

export function createMedicalRecordsPdf(records, profile) {
  const consultations = Array.isArray(records?.consultations) ? records.consultations : [];
  const prescriptions = Array.isArray(records?.prescriptions) ? records.prescriptions : [];
  const printedDate = new Date().toLocaleDateString('en-GB');
  const pages = [];
  let page = [];
  let y = 0;
  const startPage = () => {
    page = [
      { type: 'text', text: 'Medora AI Health Care', x: 202, y: 775, size: 17, bold: true },
      { type: 'text', text: 'Patient prescription · Clinical record', x: 222, y: 756, size: 10 },
      { type: 'text', text: HOSPITAL_DETAILS.name, x: 48, y: 735, size: 9, bold: true },
      { type: 'text', text: HOSPITAL_DETAILS.address, x: 48, y: 721, size: 8 },
      { type: 'text', text: `Phone: ${HOSPITAL_DETAILS.phone}   Email: ${HOSPITAL_DETAILS.email}`, x: 48, y: 708, size: 8 },
      { type: 'line', x1: 48, y1: 698, x2: 564, y2: 698 },
    ];
    y = 684;
  };
  const ensureSpace = (height) => {
    if (y - height < 58) {
      pages.push(page);
      startPage();
    }
  };
  const addText = (text, x, size = 10, bold = false, maxChars = 86) => {
    const wrapped = wrapText(text, maxChars);
    ensureSpace(wrapped.length * (size + 3));
    wrapped.forEach((line, index) => {
      page.push({ type: 'text', text: line, x, y: y - index * (size + 3), size, bold });
    });
    y -= wrapped.length * (size + 3);
  };
  const addSection = (title) => {
    ensureSpace(28);
    page.push({ type: 'fillRect', x: 48, y: y - 20, width: 516, height: 22 });
    page.push({ type: 'text', text: title, x: 56, y: y - 14, size: 10, bold: true });
    page.push({ type: 'line', x1: 48, y1: y - 21, x2: 564, y2: y - 21 });
    y -= 30;
  };
  const addTableRow = (label, value) => {
    const labelLines = wrapText(label, 24);
    const valueLines = wrapText(value || 'Not recorded', 56);
    const rowHeight = Math.max(22, Math.max(labelLines.length, valueLines.length) * 12 + 8);
    ensureSpace(rowHeight);
    const top = y;
    page.push({ type: 'fillRect', x: 48, y: top - rowHeight, width: 148, height: rowHeight });
    page.push({ type: 'line', x1: 48, y1: top, x2: 564, y2: top });
    page.push({ type: 'line', x1: 48, y1: top - rowHeight, x2: 564, y2: top - rowHeight });
    page.push({ type: 'line', x1: 48, y1: top, x2: 48, y2: top - rowHeight });
    page.push({ type: 'line', x1: 196, y1: top, x2: 196, y2: top - rowHeight });
    page.push({ type: 'line', x1: 564, y1: top, x2: 564, y2: top - rowHeight });
    labelLines.forEach((line, index) => page.push({
      type: 'text', text: line, x: 54, y: top - 14 - index * 12, size: 8, bold: true,
    }));
    valueLines.forEach((line, index) => page.push({
      type: 'text', text: line, x: 204, y: top - 14 - index * 12, size: 9,
    }));
    y -= rowHeight;
  };
  const medicineColumns = [
    { title: 'Medicine', width: 126 },
    { title: 'Dose / route', width: 82 },
    { title: 'Frequency', width: 76 },
    { title: 'Duration', width: 68 },
    { title: 'Qty', width: 42 },
    { title: 'Instructions', width: 122 },
  ];
  const addMedicineTable = (medicines) => {
    const drawRow = (values, isHeader = false) => {
      const fontSize = isHeader ? 7 : 8;
      const cellLines = values.map((value, index) => wrapText(
        value || '—',
        Math.max(5, Math.floor(medicineColumns[index].width / (fontSize * 0.55))),
      ));
      const rowHeight = Math.max(24, Math.max(...cellLines.map((cell) => cell.length)) * 11 + 8);
      ensureSpace(rowHeight);
      const top = y;
      if (isHeader) page.push({ type: 'fillRect', x: 48, y: top - rowHeight, width: 516, height: rowHeight });
      page.push({ type: 'line', x1: 48, y1: top, x2: 564, y2: top });
      page.push({ type: 'line', x1: 48, y1: top - rowHeight, x2: 564, y2: top - rowHeight });
      let x = 48;
      cellLines.forEach((lines, index) => {
        page.push({ type: 'line', x1: x, y1: top, x2: x, y2: top - rowHeight });
        lines.forEach((line, lineIndex) => page.push({
          type: 'text',
          text: line,
          x: x + 4,
          y: top - 14 - lineIndex * 11,
          size: fontSize,
          bold: isHeader,
        }));
        x += medicineColumns[index].width;
      });
      page.push({ type: 'line', x1: 564, y1: top, x2: 564, y2: top - rowHeight });
      y -= rowHeight;
    };
    addSection('Medicines');
    drawRow(medicineColumns.map((column) => column.title), true);
    if (!medicines.length) {
      drawRow(['No medicines recorded', '', '', '', '', '']);
      return;
    }
    medicines.forEach((medicine) => drawRow([
      [medicine.name, medicine.strength, medicine.dosageForm].filter(Boolean).join(' · '),
      [medicine.dose, medicine.route].filter(Boolean).join(' / '),
      medicine.frequency,
      medicine.duration,
      medicine.quantity,
      medicine.instructions,
    ]));
  };
  const addSignatureFooter = (doctorName, doctorId, signedAt) => {
    ensureSpace(82);
    page.push({ type: 'line', x1: 48, y1: y - 32, x2: 250, y2: y - 32 });
    page.push({ type: 'text', text: "Doctor's signature", x: 96, y: y - 45, size: 9 });
    page.push({ type: 'text', text: `Doctor: ${toAsciiText(doctorName || 'Not recorded')}`, x: 340, y: y - 19, size: 8 });
    page.push({ type: 'text', text: `Doctor ID: ${toAsciiText(doctorId || 'Not recorded')}`, x: 340, y: y - 32, size: 8 });
    page.push({ type: 'text', text: `Date: ${formatDate(signedAt)}`, x: 340, y: y - 45, size: 8 });
    page.push({ type: 'text', text: `Printed on: ${printedDate}`, x: 340, y: y - 58, size: 8 });
    y -= 74;
  };
  const addPatientDetails = (doctorName, doctorId, visitDate) => {
    addSection('Patient and visit details');
    [
      ['Patient', profile?.patientName],
      ['Patient ID', profile?.patientId],
      ['Age / gender', [profile?.patientAge && `${profile.patientAge} years`, profile?.gender].filter(Boolean).join(' / ')],
      ['Patient mobile', profile?.patientmobileNo || profile?.mobileNo],
      ['Doctor', doctorName],
      ['Doctor ID', doctorId],
      ['Visit date', formatDate(visitDate)],
    ].forEach(([label, value]) => addTableRow(label, value));
  };

  startPage();
  const matchedPrescriptions = new Set();
  if (!consultations.length && !prescriptions.length) {
    addText('No consultation or prescription records are available.', 48, 10);
  }
  consultations.forEach((consultation, index) => {
    if (index) y -= 12;
    const relatedPrescriptions = prescriptions.filter((prescription) => (
      prescription.consultationId === consultation.id
      || (consultation.appointmentId && prescription.appointmentId === consultation.appointmentId)
    ));
    const doctorName = consultation.doctorName || relatedPrescriptions[0]?.doctorName;
    const doctorId = consultation.doctorId || relatedPrescriptions[0]?.doctorId;
    addSection(`Visit ${index + 1} · ${formatDate(consultation.createdAt)}`);
    addPatientDetails(doctorName, doctorId, consultation.createdAt);
    addSection('Clinical details');
    const vitals = [
      ['Blood pressure', consultation.bloodPressure],
      ['Pulse', consultation.pulse],
      ['Temperature', consultation.temperature],
      ['Oxygen saturation', consultation.oxygenSaturation],
      ['Weight', consultation.weight],
    ].filter(([, value]) => value);
    [
      ['Symptoms', consultation.symptoms],
      ['Vitals', vitals.map(([label, value]) => `${label}: ${value}`).join('; ')],
      ['Diagnosis', consultation.diagnosis],
      ['Prescription / plan', consultation.prescription],
      ['Tests advised', Array.isArray(consultation.labOrders)
        ? consultation.labOrders.join(', ')
        : consultation.labOrders],
      ['Doctor notes', consultation.doctorNotes],
      ['Follow-up date', consultation.followUpDate],
    ].forEach(([label, value]) => addTableRow(label, value));
    relatedPrescriptions.forEach((prescription) => {
      matchedPrescriptions.add(prescription);
      addMedicineTable(prescription.medications || []);
    });
    if (!relatedPrescriptions.length) addMedicineTable([]);
    addSignatureFooter(doctorName, doctorId, consultation.createdAt);
  });

  prescriptions.filter((prescription) => !matchedPrescriptions.has(prescription)).forEach((prescription) => {
    addSection('Medication prescription');
    const doctorName = prescription.doctorName;
    const doctorId = prescription.doctorId;
    addPatientDetails(doctorName, doctorId, prescription.createdAt);
    addTableRow('Diagnosis', prescription.diagnosis);
    addMedicineTable(prescription.medications || []);
    addSignatureFooter(doctorName, doctorId, prescription.createdAt);
  });
  pages.push(page);

  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Kids [${pages.map((_, index) => `${5 + index * 2} 0 R`).join(' ')}] /Count ${pages.length} >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>',
  ];
  pages.forEach((pageLines, index) => {
    const pageId = 5 + index * 2;
    const streamId = pageId + 1;
    const content = pageLines.map((item) => {
      if (item.type === 'line') {
        return `0.82 0.87 0.84 RG 0.6 w ${item.x1} ${item.y1} m ${item.x2} ${item.y2} l S`;
      }
      if (item.type === 'fillRect') {
        return `0.92 0.96 0.94 rg ${item.x} ${item.y} ${item.width} ${item.height} re f`;
      }
      return `BT /${item.bold ? 'F2' : 'F1'} ${item.size} Tf ${item.x} ${item.y} Td (${escapePdfText(item.text)}) Tj ET`;
    }).join('\n');
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${streamId} 0 R >>`,
      `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    );
  });

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(pdf.length);
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.slice(1).forEach((offset) => {
    pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
  });
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return new Blob([pdf], { type: 'application/pdf' });
}

export function downloadMedicalRecordsPdf(records, profile) {
  const pdf = createMedicalRecordsPdf(records, profile);
  const url = URL.createObjectURL(pdf);
  const link = document.createElement('a');
  const patientId = String(profile?.patientId || 'patient').replace(/[^a-zA-Z0-9-]/g, '-');
  link.href = url;
  link.download = `medical-records-${patientId}.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
