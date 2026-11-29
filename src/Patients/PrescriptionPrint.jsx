export default function PrescriptionPrint({ visit, patient, doctor, onPrint, onDownload, onClose }) {
  const consultation = visit.consultation;

  return (
    <div className="prescription-print-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section className="prescription-print-dialog" role="dialog" aria-modal="true"
        aria-labelledby="prescription-print-title">
        <header>
          <div>
            <p className="prescription-print-eyebrow">MEDCARE HOSPITAL</p>
            <h2 id="prescription-print-title">Visit prescription</h2>
          </div>
          <button type="button" className="prescription-print-close" onClick={onClose} aria-label="Close prescription">×</button>
        </header>
        <div className="prescription-print-meta">
          <div><b>Patient</b><span>{patient.patientName || 'Patient'}</span></div>
          <div><b>Patient ID</b><span>{patient.patientId || 'Not recorded'}</span></div>
          <div><b>Date</b><span>{visit.date || 'Date not recorded'}</span></div>
          <div><b>Doctor</b><span>{doctor?.doctorName || consultation?.doctorName || 'Doctor'}</span></div>
          <div><b>Diagnosis</b><span>{visit.diagnosis || 'Not recorded'}</span></div>
          {consultation?.symptoms && <div><b>Symptoms</b><span>{consultation.symptoms}</span></div>}
          {consultation?.prescription && <div><b>Advice</b><span>{consultation.prescription}</span></div>}
          {consultation?.followUpDate && <div><b>Follow-up</b><span>{consultation.followUpDate}</span></div>}
          <div><b>Tests</b><span>{visit.tests.length ? visit.tests.map((test) => test.name).join(', ') : 'None recorded'}</span></div>
        </div>
        <section className="prescription-print-medicines">
          <h3>Medicines</h3>
          {!visit.medicines.length ? <p>No medicines recorded.</p> : <ul>
            {visit.medicines.map((medicine, index) => <li key={`${medicine.medicationId || medicine.name}-${index}`}>
              <strong>{medicine.name || 'Medicine'}</strong>
              <span>{[medicine.strength, medicine.dosageForm].filter(Boolean).join(' · ')}</span>
              <p>{[medicine.dose, medicine.route, medicine.frequency, medicine.duration]
                .filter(Boolean).join(' · ')}{medicine.quantity ? ` · Quantity ${medicine.quantity}` : ''}</p>
              {medicine.instructions && <p>Instructions: {medicine.instructions}</p>}
            </li>)}
          </ul>}
        </section>
        <footer>
          <button type="button" className="btn" onClick={onClose}>Close</button>
          <button type="button" className="btn" onClick={onDownload}>Download PDF</button>
          <button type="button" className="btn pri" onClick={onPrint}>Print prescription</button>
        </footer>
      </section>
    </div>
  );
}
