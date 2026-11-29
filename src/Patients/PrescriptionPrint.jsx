import { HOSPITAL_DETAILS } from './medicalRecordsPdf';

export default function PrescriptionPrint({ visit, patient, doctor, onPrint, onDownload, onClose }) {
  const consultation = visit.consultation;
  const prescription = visit.prescriptions?.[0];
  const doctorName = doctor?.doctorName || consultation?.doctorName || prescription?.doctorName;
  const doctorId = consultation?.doctorId || prescription?.doctorId;

  return (
    <div className="prescription-print-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section className="prescription-print-dialog" role="dialog" aria-modal="true"
        aria-labelledby="prescription-print-title">
        <header>
          <div className="prescription-print-brand">
            <img src="/medora_ai_logo.svg" alt="Medora AI Health Care" />
            <div>
              <p className="prescription-print-eyebrow">MEDORA AI HEALTH CARE</p>
              <h2 id="prescription-print-title">Patient prescription</h2>
              <p className="prescription-print-contact">{HOSPITAL_DETAILS.name} · {HOSPITAL_DETAILS.address}</p>
              <p className="prescription-print-contact">
                Phone: {HOSPITAL_DETAILS.phone} · Email: {HOSPITAL_DETAILS.email}
              </p>
            </div>
          </div>
          <button type="button" className="prescription-print-close" onClick={onClose} aria-label="Close prescription">×</button>
        </header>
        <div className="prescription-print-meta">
          <div><b>Patient</b><span>{patient.patientName || 'Patient'}</span></div>
          <div><b>Patient ID</b><span>{patient.patientId || 'Not recorded'}</span></div>
          <div><b>Age / gender</b><span>{patient.patientAge || 'Not recorded'} / {patient.gender || 'Not recorded'}</span></div>
          <div><b>Patient phone</b><span>{patient.patientmobileNo || patient.mobileNo || 'Not recorded'}</span></div>
          <div><b>Date</b><span>{visit.date || 'Date not recorded'}</span></div>
          <div><b>Doctor</b><span>{doctorName || 'Not recorded'}</span></div>
          <div><b>Doctor ID</b><span>{doctorId || 'Not recorded'}</span></div>
          <div><b>Diagnosis</b><span>{visit.diagnosis || 'Not recorded'}</span></div>
          {consultation?.symptoms && <div><b>Symptoms</b><span>{consultation.symptoms}</span></div>}
          {consultation?.prescription && <div><b>Advice</b><span>{consultation.prescription}</span></div>}
          {consultation?.followUpDate && <div><b>Follow-up</b><span>{consultation.followUpDate}</span></div>}
          <div><b>Tests</b><span>{visit.tests.length ? visit.tests.map((test) => test.name).join(', ') : 'None recorded'}</span></div>
        </div>
        <section className="prescription-print-medicines">
          <h3>Medicines</h3>
          <div className="prescription-print-table-wrap">
            <table>
              <thead><tr><th>Medicine</th><th>Dose / route</th><th>Frequency</th><th>Duration</th><th>Qty</th><th>Instructions</th></tr></thead>
              <tbody>{visit.medicines.length ? visit.medicines.map((medicine, index) => <tr
                key={`${medicine.medicationId || medicine.name}-${index}`}>
                <td>{[medicine.name || 'Medicine', medicine.strength, medicine.dosageForm].filter(Boolean).join(' · ')}</td>
                <td>{[medicine.dose, medicine.route].filter(Boolean).join(' / ') || '—'}</td>
                <td>{medicine.frequency || '—'}</td>
                <td>{medicine.duration || '—'}</td>
                <td>{medicine.quantity || '—'}</td>
                <td>{medicine.instructions || '—'}</td>
              </tr>) : <tr><td colSpan="6">No medicines recorded.</td></tr>}</tbody>
            </table>
          </div>
        </section>
        <div className="prescription-print-signature">
          <div className="prescription-print-signature-line" />
          <b>Doctor&apos;s signature</b>
          <span>{doctorName || 'Doctor'}{doctorId ? ` · ID ${doctorId}` : ''}</span>
          <span>Date: {visit.date || 'Date not recorded'}</span>
        </div>
        <footer>
          <button type="button" className="btn" onClick={onClose}>Close</button>
          <button type="button" className="btn" onClick={onDownload}>Download PDF</button>
          <button type="button" className="btn pri" onClick={onPrint}>Print prescription</button>
        </footer>
      </section>
    </div>
  );
}
