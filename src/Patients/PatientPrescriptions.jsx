import { useState } from 'react';
import PrescriptionPrint from './PrescriptionPrint';
import './PatientPrescriptions.css';

export default function PatientPrescriptions({
  patient,
  doctor,
  visits,
  tests,
  loading,
  error,
  onPrint,
  onDownload,
}) {
  const [open, setOpen] = useState(null);

  if (error) return <div className="patient-prescriptions consult"><div className="empty" role="alert">{error}</div></div>;
  if (loading) return <div className="patient-prescriptions consult"><div className="empty">Loading your prescriptions…</div></div>;

  return (
    <div className="patient-prescriptions consult">
      <section>
        <div className="panel who">
          <div>
            <h2>{patient.patientName || 'Patient'}</h2>
            <p>{patient.patientAge ? `${patient.patientAge} yrs` : 'Age not recorded'}
              {patient.gender ? `, ${patient.gender}` : ''}</p>
          </div>
          <div className="id">{patient.patientId || 'Patient ID not recorded'}</div>
        </div>

        <div className="panel sec">
          <h2 id="patient-prescriptions-title">My prescriptions</h2>
          {!visits.length && (
            <div className="empty">No prescriptions yet. Your doctor’s prescriptions appear here after a visit.</div>
          )}
          {visits.map((visit) => (
            <div className="visit" key={visit.id}>
              <div>
                <b>{visit.diagnosis || 'Consultation'}</b><br />
                <span>{visit.date} · {visit.medicines.length} medicines, {visit.tests.length} tests</span>
              </div>
              <button type="button" className="btn sm" onClick={() => setOpen(visit)}>View and print</button>
            </div>
          ))}
        </div>

        <div className="panel sec">
          <h2>Tests to get done</h2>
          <div className="body chips">
            {!tests.length && <span className="muted">No tests pending.</span>}
            {tests.map((test, index) => (
              <span className="chip" key={`${test.name}-${test.consultationId || index}`}>{test.name}</span>
            ))}
          </div>
        </div>
      </section>

      {open && <PrescriptionPrint
        visit={open}
        patient={patient}
        doctor={doctor}
        onPrint={() => onPrint(open)}
        onDownload={() => onDownload(open)}
        onClose={() => setOpen(null)}
      />}
    </div>
  );
}
