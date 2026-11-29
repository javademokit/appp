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

const addField = (lines, label, value) => {
  wrapText(`${label}: ${value || 'Not recorded'}`).forEach((text, index) => {
    lines.push({ text: index ? `  ${text}` : text, size: 10 });
  });
};

const appendPrescription = (lines, prescription) => {
  const status = prescription.status ? ` · ${prescription.status}` : '';
  lines.push({ text: `Medication prescription${status}`, size: 12, bold: true, gapAfter: 3 });
  (prescription.medications || []).forEach((medicine) => {
    lines.push({
      text: `${medicine.name || 'Medicine'}${[medicine.strength, medicine.dosageForm].filter(Boolean).length
        ? ` · ${[medicine.strength, medicine.dosageForm].filter(Boolean).join(' · ')}`
        : ''}`,
      size: 10,
      bold: true,
    });
    addField(lines, 'Dose / route', [medicine.dose, medicine.route].filter(Boolean).join(' / '));
    addField(lines, 'Frequency', medicine.frequency);
    addField(lines, 'Duration', medicine.duration);
    addField(lines, 'Quantity', medicine.quantity);
    if (medicine.instructions) addField(lines, 'Instructions', medicine.instructions);
  });
  if (!prescription.medications?.length) addField(lines, 'Medicines', 'None recorded');
};

export function createMedicalRecordsPdf(records, profile) {
  const consultations = Array.isArray(records?.consultations) ? records.consultations : [];
  const prescriptions = Array.isArray(records?.prescriptions) ? records.prescriptions : [];
  const lines = [
    { text: 'Patient medical records', size: 18, bold: true, gapAfter: 8 },
    { text: `Patient: ${profile?.patientName || 'Patient'}`, size: 11 },
    { text: `Patient ID: ${profile?.patientId || 'Not recorded'}`, size: 11, gapAfter: 12 },
  ];
  const matchedPrescriptions = new Set();

  if (!consultations.length && !prescriptions.length) {
    lines.push({ text: 'No consultation or prescription records are available.', size: 11 });
  }

  consultations.forEach((consultation, index) => {
    if (index) lines.push({ text: '', size: 8, gapAfter: 8 });
    lines.push({
      text: `Visit ${index + 1} · ${formatDate(consultation.createdAt)}`,
      size: 14,
      bold: true,
      gapAfter: 3,
    });
    addField(lines, 'Doctor', consultation.doctorName);
    addField(lines, 'Symptoms', consultation.symptoms);
    const vitals = [
      ['Blood pressure', consultation.bloodPressure],
      ['Pulse', consultation.pulse],
      ['Temperature', consultation.temperature],
      ['Oxygen saturation', consultation.oxygenSaturation],
      ['Weight', consultation.weight],
    ].filter(([, value]) => value);
    addField(lines, 'Vitals', vitals.map(([label, value]) => `${label}: ${value}`).join('; '));
    addField(lines, 'Diagnosis', consultation.diagnosis);
    addField(lines, 'Prescription / plan', consultation.prescription);
    if (consultation.labOrders?.length) addField(lines, 'Lab / diagnostic orders', consultation.labOrders.join(', '));
    if (consultation.doctorNotes) addField(lines, 'Doctor notes', consultation.doctorNotes);
    if (consultation.followUpDate) addField(lines, 'Follow-up date', consultation.followUpDate);

    const relatedPrescriptions = prescriptions.filter((prescription) => (
      prescription.consultationId === consultation.id
      || (consultation.appointmentId && prescription.appointmentId === consultation.appointmentId)
    ));
    relatedPrescriptions.forEach((prescription) => {
      matchedPrescriptions.add(prescription);
      appendPrescription(lines, prescription);
    });
  });

  const otherPrescriptions = prescriptions.filter((prescription) => !matchedPrescriptions.has(prescription));
  if (otherPrescriptions.length) {
    lines.push({ text: 'Other medication prescriptions', size: 14, bold: true, gapAfter: 4 });
    otherPrescriptions.forEach((prescription) => {
      lines.push({ text: `Date: ${formatDate(prescription.createdAt)}`, size: 10 });
      addField(lines, 'Doctor', prescription.doctorName);
      addField(lines, 'Diagnosis', prescription.diagnosis);
      appendPrescription(lines, prescription);
    });
  }

  const pages = [];
  let page = [];
  let y = 735;
  const startPage = () => {
    page = [
      { text: 'MEDCARE HOSPITAL', y: 775, size: 10, bold: true },
      { text: 'Patient medical record', y: 755, size: 14, bold: true },
    ];
    y = 735;
  };
  startPage();
  lines.forEach((line) => {
    const height = line.size + 5 + (line.gapAfter || 0);
    if (y - height < 48) {
      pages.push(page);
      startPage();
    }
    wrapText(line.text).forEach((text) => {
      if (y - line.size - 5 < 48) {
        pages.push(page);
        startPage();
      }
      page.push({ text, y, size: line.size, bold: line.bold });
      y -= line.size + 5;
    });
    y -= line.gapAfter || 0;
  });
  if (page.length) pages.push(page);

  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Kids [${pages.map((_, index) => `${5 + index * 2} 0 R`).join(' ')}] /Count ${pages.length} >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>',
  ];
  pages.forEach((pageLines, index) => {
    const pageId = 5 + index * 2;
    const streamId = pageId + 1;
    const content = pageLines.map((line) => (
      `BT /${line.bold ? 'F2' : 'F1'} ${line.size} Tf 48 ${line.y} Td (${escapePdfText(line.text)}) Tj ET`
    )).join('\n');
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
