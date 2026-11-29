import { useCallback, useEffect, useMemo, useState } from 'react';
import { ClipboardList, LogOut, Printer } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { apiFetch } from '../API/api';
import BrandLogo from '../components/BrandLogo';
import { api as payrollApi } from '../payrollDesk/payrollApi';
import DoctorAttendanceLeave from './DoctorAttendanceLeave';
import DoctorOvertime from './DoctorOvertime';
import './DoctorDashboard.css';

const emptyConsultation = {
  symptoms: '',
  bloodPressure: '',
  pulse: '',
  temperature: '',
  oxygenSaturation: '',
  weight: '',
  diagnosis: '',
  prescription: '',
  labOrders: '',
  doctorNotes: '',
  followUpDate: '',
};

const labOrderSuggestions = [
  'Complete Blood Count (CBC)',
  'Blood Chemistry Test',
  'Lipid Profile',
  'Urinalysis',
  'Urine Culture',
  'X-ray',
  'Ultrasound',
  'ECG',
  'Thyroid Function Test',
];

async function readResponse(response, fallback) {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401) {
      throw new Error('Your doctor session has expired. Please sign in again.');
    }
    const message = data.message || data.detail || data.title || data.errorDescription;
    throw new Error(message || `${fallback} (${response.status})`);
  }
  return data;
}

async function loadConsultationsFromPatientRecords() {
  const dashboard = await readResponse(
    await apiFetch('/doctor-portal/dashboard'),
    'Could not load doctor appointments',
  );
  if (!Array.isArray(dashboard.appointments)) {
    throw new Error('Doctor dashboard returned an invalid appointment list');
  }

  const patientIds = [...new Set(dashboard.appointments
    .map((appointment) => appointment.patientId)
    .filter(Boolean))];
  const patientRecords = await Promise.all(patientIds.map(async (patientId) => {
    const record = await readResponse(
      await apiFetch(`/doctor-portal/patients/${encodeURIComponent(patientId)}`),
      `Could not load records for patient ${patientId}`,
    );
    if (!Array.isArray(record.consultations)) {
      throw new Error(`Patient record for ${patientId} returned an invalid consultation list`);
    }
    return record.consultations.map((consultation) => ({
      ...consultation,
      patientId: consultation.patientId || patientId,
      patientName: consultation.patientName || record.patient?.patientName || 'Patient',
    }));
  }));
  return patientRecords.flat();
}

async function loadDoctorConsultationHistory() {
  const response = await apiFetch('/doctor-portal/consultations');
  if (response.status === 405) return loadConsultationsFromPatientRecords();
  const consultations = await readResponse(response, 'Could not load consultation history');
  if (!Array.isArray(consultations)) throw new Error('Consultation history returned an invalid list');
  return consultations;
}

function escapePrintValue(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);
}

function formatPrintDate(value) {
  const date = value ? new Date(value) : new Date();
  return Number.isNaN(date.getTime()) ? String(value || 'Date not recorded') : date.toLocaleString('en-GB');
}

function getDoctorDisplayId(recordedId, doctorProfile) {
  const id = String(recordedId || '').trim();
  const employeeId = String(doctorProfile?.employeeId || '').trim();
  if (employeeId && (!id || id === doctorProfile.id || id === employeeId)) return employeeId;
  return /^DT-[A-Z0-9]+$/i.test(id) ? id : 'Not recorded';
}

function PayslipDownloadPanel({
  month,
  year,
  onMonthChange,
  onYearChange,
  onSubmit,
  loading,
  error,
  success,
}) {
  return (
    <section className="doctor-panel doctor-payslip-panel" id="doctor-payslips">
      <div className="doctor-panel-heading">
        <div><h2>Download payslip</h2><p>Select a processed payroll month to download your payslip.</p></div>
      </div>
      <form className="doctor-payslip-form" onSubmit={onSubmit}>
        <label>Month
          <select aria-label="Payslip month" required value={month} onChange={onMonthChange}>
            {Array.from({ length: 12 }, (_, index) => {
              const value = String(index + 1).padStart(2, '0');
              return <option key={value} value={value}>
                {new Date(2000, index, 1).toLocaleDateString('en-US', { month: 'long' })}
              </option>;
            })}
          </select>
        </label>
        <label>Year
          <input aria-label="Payslip year" type="number" min="2000" max={new Date().getFullYear()}
            step="1" required value={year} onChange={onYearChange} />
        </label>
        <button className="doctor-submit" type="submit" disabled={loading}>
          {loading ? 'Loading payslip…' : 'Download payslip'}
        </button>
      </form>
      {error && <p className="doctor-alert error doctor-payslip-error" role="alert">{error}</p>}
      {success && <p className="doctor-alert success doctor-payslip-error" role="status">{success}</p>}
    </section>
  );
}

function getDoctorWorkspaceView() {
  const views = {
    '#doctor-patient-view': 'patient',
    '#doctor-attendance': 'attendance',
    '#doctor-overtime': 'overtime',
    '#doctor-payslips': 'payslip',
  };
  return views[window.location.hash] || 'consultation';
}

export default function DoctorDashboard() {
  const [dashboard, setDashboard] = useState(null);
  const [shifts, setShifts] = useState([]);
  const [selectedAppointment, setSelectedAppointment] = useState(null);
  const [consultationDraftId, setConsultationDraftId] = useState('');
  const [draftPersistenceUnavailable, setDraftPersistenceUnavailable] = useState(false);
  const [patient360, setPatient360] = useState(null);
  const [doctorConsultationHistory, setDoctorConsultationHistory] = useState([]);
  const [consultationHistoryLoading, setConsultationHistoryLoading] = useState(false);
  const [consultationHistoryError, setConsultationHistoryError] = useState('');
  const [historySearch, setHistorySearch] = useState('');
  const [historyFromDate, setHistoryFromDate] = useState('');
  const [historyToDate, setHistoryToDate] = useState('');
  const [patientSearch, setPatientSearch] = useState('');
  const [consultation, setConsultation] = useState(emptyConsultation);
  const [labOrderInput, setLabOrderInput] = useState('');
  const [medicationCatalog, setMedicationCatalog] = useState([]);
  const [medicationDepartment, setMedicationDepartment] = useState('All departments');
  const [medicationOrders, setMedicationOrders] = useState([]);
  const [printableConsultation, setPrintableConsultation] = useState(null);
  const [printablePrescription, setPrintablePrescription] = useState(null);
  const [payslipMonth, setPayslipMonth] = useState(String(new Date().getMonth() + 1).padStart(2, '0'));
  const [payslipYear, setPayslipYear] = useState(String(new Date().getFullYear()));
  const [payslipLoading, setPayslipLoading] = useState(false);
  const [payslipError, setPayslipError] = useState('');
  const [payslipSuccess, setPayslipSuccess] = useState('');
  const [workspaceView, setWorkspaceView] = useState(getDoctorWorkspaceView);
  const showPayslipOnly = workspaceView === 'payslip';
  const showAttendanceOnly = workspaceView === 'attendance';
  const showOvertimeOnly = workspaceView === 'overtime';
  const showPatientPreview = workspaceView === 'patient';
  const [loading, setLoading] = useState(true);
  const [shiftsLoading, setShiftsLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [attendanceBusy, setAttendanceBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    const updateWorkspaceView = () => {
      setWorkspaceView(getDoctorWorkspaceView());
    };
    window.addEventListener('hashchange', updateWorkspaceView);
    return () => window.removeEventListener('hashchange', updateWorkspaceView);
  }, []);

  useEffect(() => {
    if (!showPatientPreview) return undefined;
    let active = true;
    setDoctorConsultationHistory([]);
    setConsultationHistoryLoading(true);
    setConsultationHistoryError('');
    loadDoctorConsultationHistory()
      .then((result) => {
        if (active) setDoctorConsultationHistory(result);
      })
      .catch((requestError) => {
        if (active) setConsultationHistoryError(requestError.message || 'Could not load consultation history');
      })
      .finally(() => {
        if (active) setConsultationHistoryLoading(false);
      });
    return () => { active = false; };
  }, [showPatientPreview]);

  const refresh = useCallback(async () => {
    setLoading(true);
    setShiftsLoading(true);
    setError('');
    try {
      const result = await readResponse(
        await apiFetch('/doctor-portal/dashboard'),
        'Could not load today’s doctor dashboard',
      );
      if (!Array.isArray(result.appointments)) throw new Error('Doctor dashboard returned an invalid appointment list');
      setDashboard(result);
    } catch (requestError) {
      setError(requestError.message || 'Could not load doctor dashboard');
      setLoading(false);
      setShiftsLoading(false);
      return;
    }
    setLoading(false);

    const [medicationsResult, shiftsResult] = await Promise.allSettled([
      (async () => {
        const medications = await readResponse(
          await apiFetch('/doctor-portal/medications'),
          'Could not load the pharmacy medicine catalog',
        );
        if (!Array.isArray(medications)) throw new Error('The pharmacy medicine catalog returned an invalid list');
        return medications;
      })(),
      payrollApi.myShiftAttendance().then((ownShifts) => {
        if (!Array.isArray(ownShifts)) throw new Error('Doctor attendance returned an invalid shift list');
        return ownShifts;
      }),
    ]);

    const optionalErrors = [];
    if (medicationsResult.status === 'fulfilled') {
      setMedicationCatalog(medicationsResult.value);
    } else {
      optionalErrors.push(medicationsResult.reason?.message || 'Could not load the pharmacy medicine catalog');
    }
    if (shiftsResult.status === 'fulfilled') {
      setShifts(shiftsResult.value);
    } else {
      optionalErrors.push(shiftsResult.reason?.message || 'Could not load doctor attendance');
    }
    setShiftsLoading(false);
    if (optionalErrors.length) setError(optionalErrors.join(' '));
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const appointments = useMemo(() => dashboard?.appointments ?? [], [dashboard?.appointments]);
  const appointmentsById = useMemo(() => new Map(appointments.map((appointment) => [appointment.id, appointment])),
    [appointments]);
  const doctor = dashboard?.doctor;
  const filteredAppointments = useMemo(() => {
    const query = patientSearch.trim().toLocaleLowerCase();
    if (!query) return appointments;
    return appointments.filter((appointment) =>
      [appointment.patientName, appointment.patientId, appointment.reason, appointment.date]
        .some((value) => String(value || '').toLocaleLowerCase().includes(query)));
  }, [appointments, patientSearch]);

  const selectAppointment = async (appointment) => {
    setSelectedAppointment(appointment);
    setConsultationDraftId('');
    setDraftPersistenceUnavailable(false);
    setPatient360(null);
    setConsultation(emptyConsultation);
    setLabOrderInput('');
    setMedicationOrders([]);
    setMedicationDepartment('All departments');
    setPrintablePrescription(null);
    setSuccess('');
    setError('');
    if (!appointment.patientId) {
      setError('This appointment has no Patient ID, so its medical record cannot be opened.');
      return;
    }
    try {
      const result = await readResponse(
        await apiFetch(`/doctor-portal/patients/${encodeURIComponent(appointment.patientId)}`),
        'Could not load the patient record',
      );
      if (String(appointment.appointmentStatus || '').toLowerCase() === 'completed') {
        const savedConsultation = result.consultations?.find((item) => item.appointmentId === appointment.id);
        const savedPrescription = result.prescriptions?.find((item) => item.appointmentId === appointment.id);
        if (savedConsultation) {
          setConsultation({
            symptoms: savedConsultation.symptoms || '',
            bloodPressure: savedConsultation.bloodPressure || '',
            pulse: savedConsultation.pulse || '',
            temperature: savedConsultation.temperature || '',
            oxygenSaturation: savedConsultation.oxygenSaturation || '',
            weight: savedConsultation.weight || '',
            diagnosis: savedConsultation.diagnosis || '',
            prescription: savedConsultation.prescription || '',
            labOrders: Array.isArray(savedConsultation.labOrders)
              ? savedConsultation.labOrders.join('\n')
              : '',
            doctorNotes: savedConsultation.doctorNotes || '',
            followUpDate: savedConsultation.followUpDate || '',
          });
        }
        if (savedPrescription?.medications?.length) {
          setMedicationOrders(savedPrescription.medications.map((item) => ({
            medicationId: item.medicationId || '',
            dose: item.dose || '',
            route: item.route || 'Oral',
            frequency: item.frequency || '',
            duration: item.duration || '',
            quantity: item.quantity ? String(item.quantity) : '',
            instructions: item.instructions || '',
          })));
        }
      } else {
        const draftResponse = await apiFetch('/doctor-portal/consultations/drafts', {
          method: 'POST',
          body: JSON.stringify({ appointmentId: appointment.id }),
        });
        if (draftResponse.status === 404) {
          const responseData = await draftResponse.json().catch(() => ({}));
          const responseMessage = responseData?.message || responseData?.detail || responseData?.title || '';
          if (/appointment.*not found/i.test(responseMessage)) throw new Error(responseMessage);
          setDraftPersistenceUnavailable(true);
        } else {
          const draft = await readResponse(draftResponse, 'Could not open the consultation draft');
          setConsultationDraftId(draft.id || '');
          setConsultation({
            symptoms: draft.symptoms || '',
            bloodPressure: draft.bloodPressure || '',
            pulse: draft.pulse || '',
            temperature: draft.temperature || '',
            oxygenSaturation: draft.oxygenSaturation || '',
            weight: draft.weight || '',
            diagnosis: draft.diagnosis || '',
            prescription: draft.prescription || '',
            labOrders: Array.isArray(draft.labOrders) ? draft.labOrders.join('\n') : '',
            doctorNotes: draft.doctorNotes || '',
            followUpDate: draft.followUpDate || '',
          });
          setMedicationOrders((draft.draftMedicationOrders || []).map((item) => ({
            medicationId: item.medicationId || '',
            dose: item.dose || '',
            route: item.route || 'Oral',
            frequency: item.frequency || '',
            duration: item.duration || '',
            quantity: item.quantity ? String(item.quantity) : '',
            instructions: item.instructions || '',
          })));
        }
      }
      setPatient360(result);
    } catch (requestError) {
      setError(requestError.message || 'Could not load the patient record');
    }
  };

  const submitConsultation = async (event) => {
    event.preventDefault();
    if (!selectedAppointment) return;
    setSaving(true);
    setError('');
    setSuccess('');
    setPrintableConsultation(null);
    setPrintablePrescription(null);
    try {
      const requestBody = {
        ...consultation,
        appointmentId: selectedAppointment.id,
        labOrders: consultation.labOrders.split(/\n|,/).map((order) => order.trim()).filter(Boolean),
        medicationOrders: medicationOrders.map((order) => ({
          ...order,
          quantity: Number(order.quantity),
        })),
      };
      const endpoint = consultationDraftId
        ? `/doctor-portal/consultations/drafts/${encodeURIComponent(consultationDraftId)}/complete`
        : '/doctor-portal/consultations';
      const result = await readResponse(await apiFetch(endpoint, {
        method: 'POST',
        body: JSON.stringify(requestBody),
      }), 'Could not complete the consultation');
      if (!result.consultation) {
        throw new Error('Consultation was saved, but its clinical details were not returned. Refresh and check the patient record.');
      }
      setPrintableConsultation({
        ...result.consultation,
        patientName: selectedAppointment.patientName,
        patientId: selectedAppointment.patientId,
        doctorName: dashboard?.doctor?.doctorName,
        doctorId: result.consultation.doctorId || dashboard?.doctor?.id,
        medicationPrescription: result.medicationPrescription?.id ? result.medicationPrescription : null,
      });
      if (result.medicationPrescription?.id) {
        setPrintablePrescription({
          ...result.medicationPrescription,
          patientName: result.medicationPrescription.patientName || selectedAppointment.patientName,
          patientId: result.medicationPrescription.patientId || selectedAppointment.patientId,
          doctorName: result.medicationPrescription.doctorName || dashboard?.doctor?.doctorName,
          doctorId: dashboard?.doctor?.employeeId
            || result.medicationPrescription.doctorId
            || result.consultation.doctorId
            || dashboard?.doctor?.id,
        });
      }
      setSuccess(`Consultation saved for ${selectedAppointment.patientName}.`);
      setSelectedAppointment(null);
      setConsultationDraftId('');
      setDraftPersistenceUnavailable(false);
      setPatient360(null);
      setConsultation(emptyConsultation);
      setMedicationOrders([]);
      await refresh();
    } catch (requestError) {
      setError(requestError.message || 'Could not complete the consultation');
    } finally {
      setSaving(false);
    }
  };

  const saveConsultationDraft = async () => {
    if (!selectedAppointment || !consultationDraftId) {
      setError('Select an appointment to save its consultation draft.');
      return;
    }
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const saved = await readResponse(await apiFetch(
        `/doctor-portal/consultations/drafts/${encodeURIComponent(consultationDraftId)}`,
        {
          method: 'PUT',
          body: JSON.stringify({
            ...consultation,
            appointmentId: selectedAppointment.id,
            labOrders: consultation.labOrders.split(/\n|,/).map((order) => order.trim()).filter(Boolean),
            medicationOrders: medicationOrders.map((order) => ({
              ...order,
              quantity: Number(order.quantity),
            })),
          }),
        },
      ), 'Could not save consultation draft');
      setSuccess(`Draft saved for ${selectedAppointment.patientName}.`);
      setConsultationDraftId(saved.id || consultationDraftId);
    } catch (requestError) {
      setError(requestError.message || 'Could not save consultation draft');
    } finally {
      setSaving(false);
    }
  };

  const logout = async () => {
    try {
      await apiFetch('/users/logout', { method: 'POST' });
    } finally {
      navigate('/DoctorLogin', { replace: true });
    }
  };

  const updateConsultation = (event) => {
    const { name, value } = event.target;
    setConsultation((current) => ({ ...current, [name]: value }));
  };

  const addLabOrder = (order) => {
    const value = String(order || '').trim();
    if (!value) return;
    setConsultation((current) => {
      const currentOrders = current.labOrders.split(/\n|,/).map((item) => item.trim()).filter(Boolean);
      if (currentOrders.some((item) => item.toLocaleLowerCase() === value.toLocaleLowerCase())) {
        return current;
      }
      return { ...current, labOrders: [...currentOrders, value].join('\n') };
    });
    setLabOrderInput('');
  };

  const removeLabOrder = (orderToRemove) => {
    setConsultation((current) => ({
      ...current,
      labOrders: current.labOrders.split(/\n|,/).map((item) => item.trim())
        .filter((item) => item && item !== orderToRemove).join('\n'),
    }));
  };

  const departments = useMemo(() => Array.from(new Set(
    medicationCatalog.map((item) => item.department || 'General Medicine'),
  )).sort(), [medicationCatalog]);

  const availableMedications = medicationCatalog.filter((item) =>
    medicationDepartment === 'All departments' || (item.department || 'General Medicine') === medicationDepartment);
  const selectedAppointmentStatus = String(selectedAppointment?.appointmentStatus || '').toLowerCase();
  const consultationCompleted = selectedAppointmentStatus === 'completed';
  const consultationCancelled = selectedAppointmentStatus === 'cancelled';
  const consultationLocked = consultationCompleted || consultationCancelled;
  const selectedPatientConsultation = patient360?.consultations?.find(
    (item) => item.appointmentId === selectedAppointment?.id,
  );
  const selectedPatientPrescription = patient360?.prescriptions?.find(
    (item) => item.appointmentId === selectedAppointment?.id,
  );
  const filteredDoctorConsultationHistory = useMemo(() => {
    const query = historySearch.trim().toLowerCase();
    return doctorConsultationHistory.filter((item) => {
      const appointment = appointmentsById.get(item.appointmentId);
      const visitDate = item.createdAt
        ? String(item.createdAt).slice(0, 10)
        : String(appointment?.date || '').slice(0, 10);
      const orders = Array.isArray(item.labOrders)
        ? item.labOrders
        : String(item.labOrders || '').split(/\n|,/);
      const searchText = [
        item.patientName,
        item.patientId,
        appointment?.patientName,
        appointment?.patientId,
        item.symptoms,
        item.diagnosis,
        ...orders,
      ].join(' ').toLowerCase();
      return (!query || searchText.includes(query))
        && (!historyFromDate || visitDate >= historyFromDate)
        && (!historyToDate || visitDate <= historyToDate);
    }).sort((left, right) => {
      const leftDate = left.createdAt || appointmentsById.get(left.appointmentId)?.date || '';
      const rightDate = right.createdAt || appointmentsById.get(right.appointmentId)?.date || '';
      return String(rightDate).localeCompare(String(leftDate));
    });
  }, [doctorConsultationHistory, appointmentsById, historySearch, historyFromDate, historyToDate]);
  const addMedicationOrder = () => setMedicationOrders((current) => [...current, {
    medicationId: '', dose: '', route: 'Oral', frequency: '', duration: '', quantity: '', instructions: '',
  }]);

  const updateMedicationOrder = (index, field, value) => setMedicationOrders((current) =>
    current.map((order, orderIndex) => orderIndex === index ? { ...order, [field]: value } : order));

  const recordShiftAttendance = async (shift, action) => {
    setAttendanceBusy(true);
    setError('');
    setSuccess('');
    try {
      const result = await payrollApi.updateShiftAttendance(shift.id, action);
      setShifts((current) => current.map((item) => item.id === result.id ? result : item));
      setSuccess(action === 'check-in' ? 'Shift check-in recorded.' : 'Shift check-out recorded.');
    } catch (requestError) {
      setError(requestError.message || 'Could not record attendance');
    } finally {
      setAttendanceBusy(false);
    }
  };

  const printPrescription = (prescription = printablePrescription) => {
    if (!prescription) return;
    setError('');
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      setError('Your browser blocked the prescription print window. Allow pop-ups for this site, then try again.');
      return;
    }

    const prescriptionDate = formatPrintDate(prescription.createdAt);
    const patientName = prescription.patientName || patient360?.patient?.patientName || selectedAppointment?.patientName;
    const patientId = prescription.patientId || patient360?.patient?.patientId || selectedAppointment?.patientId;
    const doctorName = prescription.doctorName || doctor?.doctorName;
    const doctorId = getDoctorDisplayId(
      prescription.doctor?.employeeId || prescription.doctorId || prescription.doctor?.id,
      doctor,
    );
    const medicationRows = (prescription.medications || []).map((item) => `
      <tr>
        <td>${escapePrintValue(item.name)} ${escapePrintValue([item.strength, item.dosageForm].filter(Boolean).join(' · '))}</td>
        <td>${escapePrintValue(item.dose)} · ${escapePrintValue(item.route)}</td>
        <td>${escapePrintValue(item.frequency)}</td>
        <td>${escapePrintValue(item.duration)}</td>
        <td>${escapePrintValue(item.quantity)}</td>
        <td>${escapePrintValue(item.instructions || '—')}</td>
      </tr>
    `).join('');

    printWindow.document.open();
    printWindow.document.write(`<!doctype html>
      <html lang="en">
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1">
          <title>Medication prescription · ${escapePrintValue(patientName)}</title>
          <style>
            @page { size: A4; margin: 16mm; }
            body { color: #111; background: #fff; font: 12px Arial, sans-serif; }
            header { display: flex; justify-content: space-between; align-items: end; border-bottom: 2px solid #222; padding-bottom: 12px; }
            header strong { font-size: 21px; }
            header span { font-size: 16px; }
            .print-brand { display: flex; align-items: center; gap: 12px; }
            .print-brand img { width: 105px; height: auto; }
            .details { width: 100%; margin: 20px 0; border-collapse: collapse; }
            .details th, .details td { border: 1px solid #777; padding: 8px; text-align: left; vertical-align: top; }
            .details th { width: 26%; background: #f0f0f0; color: #555; font-size: 10px; text-transform: uppercase; }
            h2 { margin: 22px 0 8px; font-size: 15px; }
            table { width: 100%; border-collapse: collapse; }
            th, td { border: 1px solid #777; padding: 8px; text-align: left; vertical-align: top; }
            th { background: #f0f0f0; }
            .footer { margin-top: 34px; border-top: 1px solid #777; padding-top: 10px; }
            @media print { tr { break-inside: avoid; } }
          </style>
        </head>
        <body>
          <header><div class="print-brand"><img src="/medora_ai_logo.svg" alt="Medora AI"><strong>MEDCARE HOSPITAL</strong></div><span>Medication prescription</span></header>
          <table class="details"><tbody>
            <tr><th scope="row">PATIENT</th><td>${escapePrintValue(patientName || 'Not recorded')}</td></tr>
            <tr><th scope="row">PATIENT ID</th><td>${escapePrintValue(patientId || 'Not recorded')}</td></tr>
            <tr><th scope="row">DOCTOR</th><td>${escapePrintValue(doctorName || 'Not recorded')}</td></tr>
            <tr><th scope="row">DOCTOR ID</th><td>${escapePrintValue(doctorId || 'Not recorded')}</td></tr>
            <tr><th scope="row">VISIT DATE</th><td>${escapePrintValue(prescriptionDate)}</td></tr>
            <tr><th scope="row">DIAGNOSIS</th><td>${escapePrintValue(prescription.diagnosis || 'Not recorded')}</td></tr>
          </tbody></table>
          <h2>Medicines</h2>
          <table>
            <thead><tr><th>Medicine</th><th>Dose / route</th><th>Frequency</th><th>Duration</th><th>Qty</th><th>Instructions</th></tr></thead>
            <tbody>${medicationRows || '<tr><td colspan="6">No medicines prescribed</td></tr>'}</tbody>
          </table>
          <p class="footer">Please follow the prescribed directions and contact your doctor if you have questions.</p>
        </body>
      </html>`);
    printWindow.document.close();
    printWindow.focus();
    printWindow.onafterprint = () => printWindow.close();
    printWindow.setTimeout(() => printWindow.print(), 250);
  };

  const printConsultationSummary = (record = printableConsultation) => {
    if (!record) return;
    setError('');
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      setError('Your browser blocked the consultation print window. Allow pop-ups for this site, then try again.');
      return;
    }

    const recordDate = formatPrintDate(record.createdAt || record.appointmentDate);
    const recordDoctorName = record.doctorName || doctor?.doctorName;
    const recordDoctorId = getDoctorDisplayId(
      record.doctor?.employeeId || record.doctorId || record.medicationPrescription?.doctorId,
      doctor,
    );
    const vitals = [
      ['Blood pressure', record.bloodPressure],
      ['Pulse', record.pulse],
      ['Temperature', record.temperature],
      ['Oxygen saturation', record.oxygenSaturation],
      ['Weight', record.weight],
    ].filter(([, value]) => value);
    const sections = [
      ['Symptoms', record.symptoms],
      ['Vitals', vitals.map(([label, value]) => `${label}: ${value}`).join(' · ')],
      ['Diagnosis', record.diagnosis],
      ['Prescription / plan', record.prescription],
      ['Lab / diagnostic orders', Array.isArray(record.labOrders) ? record.labOrders.join(', ') : record.labOrders],
      ['Doctor notes', record.doctorNotes],
      ['Follow-up date', record.followUpDate],
    ].map(([label, value]) => `
      <section><h2>${escapePrintValue(label)}</h2><p>${escapePrintValue(value || 'Not recorded')}</p></section>
    `).join('');
    const medicines = record.medicationPrescription?.medications || [];
    const medicationRows = medicines.map((item) => `
      <tr>
        <td>${escapePrintValue(item.name)} ${escapePrintValue([item.strength, item.dosageForm].filter(Boolean).join(' · '))}</td>
        <td>${escapePrintValue(item.dose)} · ${escapePrintValue(item.route)}</td>
        <td>${escapePrintValue(item.frequency)}</td>
        <td>${escapePrintValue(item.duration)}</td>
        <td>${escapePrintValue(item.quantity)}</td>
        <td>${escapePrintValue(item.instructions || '—')}</td>
      </tr>
    `).join('');

    printWindow.document.open();
    printWindow.document.write(`<!doctype html>
      <html lang="en">
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1">
          <title>Consultation record · ${escapePrintValue(record.patientName)}</title>
          <style>
            @page { size: A4; margin: 16mm; }
            body { color: #111; background: #fff; font: 12px Arial, sans-serif; }
            header { display: flex; justify-content: space-between; align-items: end; border-bottom: 2px solid #222; padding-bottom: 12px; }
            header strong { font-size: 21px; }
            header span { font-size: 16px; }
            .print-brand { display: flex; align-items: center; gap: 12px; }
            .print-brand img { width: 105px; height: auto; }
            .details { width: 100%; margin: 20px 0; border-collapse: collapse; }
            .details th, .details td { border: 1px solid #777; padding: 8px; text-align: left; vertical-align: top; }
            .details th { width: 26%; background: #f0f0f0; color: #555; font-size: 10px; text-transform: uppercase; }
            h2 { margin: 16px 0 5px; font-size: 14px; }
            p { margin: 4px 0 10px; white-space: pre-wrap; }
            table { width: 100%; border-collapse: collapse; }
            th, td { border: 1px solid #777; padding: 8px; text-align: left; vertical-align: top; }
            th { background: #f0f0f0; }
            .footer { margin-top: 34px; border-top: 1px solid #777; padding-top: 10px; }
            @media print { tr, section { break-inside: avoid; } }
          </style>
        </head>
        <body>
          <header><div class="print-brand"><img src="/medora_ai_logo.svg" alt="Medora AI"><strong>MEDCARE HOSPITAL</strong></div><span>Consultation record</span></header>
          <table class="details"><tbody>
            <tr><th scope="row">PATIENT</th><td>${escapePrintValue(record.patientName || 'Not recorded')}</td></tr>
            <tr><th scope="row">PATIENT ID</th><td>${escapePrintValue(record.patientId || 'Not recorded')}</td></tr>
            <tr><th scope="row">DOCTOR</th><td>${escapePrintValue(recordDoctorName || 'Not recorded')}</td></tr>
            <tr><th scope="row">DOCTOR ID</th><td>${escapePrintValue(recordDoctorId || 'Not recorded')}</td></tr>
            <tr><th scope="row">VISIT DATE</th><td>${escapePrintValue(recordDate)}</td></tr>
          </tbody></table>
          ${sections}
          <h2>Medicine prescription</h2>
          <table>
            <thead><tr><th>Medicine</th><th>Dose / route</th><th>Frequency</th><th>Duration</th><th>Qty</th><th>Instructions</th></tr></thead>
            <tbody>${medicationRows || '<tr><td colspan="6">No medicines prescribed</td></tr>'}</tbody>
          </table>
          <p class="footer">This record was prepared by the treating doctor. Contact the hospital if you have questions.</p>
        </body>
      </html>`);
    printWindow.document.close();
    printWindow.focus();
    printWindow.onafterprint = () => printWindow.close();
    printWindow.setTimeout(() => printWindow.print(), 250);
  };

  const printCurrentView = () => {
    const root = document.documentElement;
    root.dataset.doctorPrintView = showPatientPreview ? 'patient' : 'consultation';
    const clearPrintView = () => {
      delete root.dataset.doctorPrintView;
    };
    window.addEventListener('afterprint', clearPrintView, { once: true });
    window.print();
  };

  const loadPayslip = async (event) => {
    event.preventDefault();
    const month = `${payslipYear}-${payslipMonth}`;
    setPayslipError('');
    setPayslipSuccess('');
    setPayslipLoading(true);
    try {
      const { blob, fileName } = await payrollApi.downloadMyPayslip(month);
      const objectUrl = window.URL.createObjectURL(blob);
      const downloadLink = document.createElement('a');
      downloadLink.href = objectUrl;
      downloadLink.download = fileName || `payslip-${month}.pdf`;
      downloadLink.style.display = 'none';
      document.body.appendChild(downloadLink);
      downloadLink.click();
      downloadLink.remove();
      window.setTimeout(() => window.URL.revokeObjectURL(objectUrl), 1000);
      const monthLabel = new Date(Number(payslipYear), Number(payslipMonth) - 1, 1)
        .toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
      setPayslipSuccess(`Payslip for ${monthLabel} downloaded.`);
    } catch (requestError) {
      setPayslipError(requestError.message || 'Could not load your payslip.');
    } finally {
      setPayslipLoading(false);
    }
  };

  const payslipPanel = <PayslipDownloadPanel
    month={payslipMonth}
    year={payslipYear}
    onMonthChange={(event) => setPayslipMonth(event.target.value)}
    onYearChange={(event) => setPayslipYear(event.target.value)}
    onSubmit={loadPayslip}
    loading={payslipLoading}
    error={payslipError}
    success={payslipSuccess}
  />;

  return (
    <main className="doctor-workspace">
      <header className="doctor-topbar">
        <div className="doctor-brand-title">
          <a className="doctor-brand" href="/DoctorDashboard" aria-label="Medora AI doctor dashboard">
            <BrandLogo />
          </a>
          <div><strong>Medora AI Health Care</strong><span>Consultation and prescription</span></div>
        </div>
        <nav className="doctor-topbar-nav" aria-label="Doctor workspace">
          <a href="#doctor-dashboard" className={workspaceView === 'consultation' ? 'active' : ''}
            onClick={() => {
              setWorkspaceView('consultation');
            }}>Consultation</a>
          <a href="#doctor-patient-view" className={showPatientPreview ? 'active' : ''}
            onClick={() => {
              setWorkspaceView('patient');
            }}>Patient page</a>
          <a href="#doctor-attendance" className={showAttendanceOnly ? 'active' : ''}
            onClick={() => {
              setWorkspaceView('attendance');
            }}>Attendance &amp; leave</a>
          <a href="#doctor-overtime" className={showOvertimeOnly ? 'active' : ''}
            onClick={() => {
              setWorkspaceView('overtime');
            }}>Apply overtime</a>
          <a href="#doctor-payslips" className={showPayslipOnly ? 'active' : ''}
            onClick={() => {
              setWorkspaceView('payslip');
            }}>Download payslip</a>
        </nav>
        <div className="doctor-account">
          <div className="doctor-account-profile">
            <span>{doctor?.doctorName || 'Doctor workspace'}</span>
            {(doctor?.employeeId || doctor?.doctorDestination) && <small>
              {doctor?.employeeId && <span>{doctor.employeeId}</span>}
              {doctor?.doctorDestination && <span>{doctor.doctorDestination}</span>}
            </small>}
          </div>
          <button type="button" onClick={logout} aria-label="Sign out"><LogOut size={17} /> Sign out</button>
        </div>
      </header>

      {showPayslipOnly ? <section className="doctor-main doctor-payslip-main">
          <div className="doctor-page-heading">
            <div>
              <p className="doctor-eyebrow">Doctor workspace</p>
              <h1>Download payslip</h1>
              <p>Select a processed payroll month to download your payslip PDF.</p>
            </div>
            <a className="doctor-refresh" href="#doctor-dashboard"
              onClick={() => setWorkspaceView('consultation')}>Back to dashboard</a>
          </div>
          {payslipPanel}
        </section> : showAttendanceOnly ? <section className="doctor-main doctor-attendance-main" id="doctor-attendance">
          <div className="doctor-page-heading">
            <div>
              <p className="doctor-eyebrow">Doctor workspace</p>
              <h1>Attendance & leave</h1>
              <p>Record your scheduled shift hours and submit leave for Payroll Desk approval.</p>
            </div>
            <a className="doctor-refresh" href="#doctor-dashboard"
              onClick={() => setWorkspaceView('consultation')}>Back to dashboard</a>
          </div>
          <DoctorAttendanceLeave shifts={shifts} shiftsLoading={shiftsLoading} attendanceBusy={attendanceBusy}
            onRecordShiftAttendance={recordShiftAttendance} attendanceError={error} attendanceSuccess={success} />
        </section> : showOvertimeOnly ? <section className="doctor-main doctor-overtime-main" id="doctor-overtime">
          <div className="doctor-page-heading">
            <div>
              <p className="doctor-eyebrow">Doctor workspace</p>
              <h1>Overtime requests</h1>
              <p>Submit overtime worked and track Payroll's approval and payment decision.</p>
            </div>
            <a className="doctor-refresh" href="#doctor-dashboard"
              onClick={() => setWorkspaceView('consultation')}>Back to dashboard</a>
          </div>
          <DoctorOvertime />
        </section> : showPatientPreview ? <section className="doctor-main doctor-patient-history" id="doctor-patient-view">
          <div className="doctor-page-heading">
            <div>
              <p className="doctor-eyebrow">Doctor workspace</p>
              <h1>Patient consultation history</h1>
              <p>Completed consultations recorded by you, listed by date with a printable visit summary.</p>
            </div>
            <button type="button" className="doctor-open-button doctor-print-current-view"
              onClick={printCurrentView}>
              <Printer size={15} aria-hidden="true" /> Print consultation table
            </button>
          </div>
          {consultationHistoryError && <div className="doctor-alert error" role="alert">{consultationHistoryError}</div>}
          <div className="doctor-history-filters">
            <label>Search records
              <input aria-label="Search consultation records" type="search" value={historySearch}
                onChange={(event) => setHistorySearch(event.target.value)}
                placeholder="Patient, ID, symptoms, diagnosis, or test" />
            </label>
            <label>From date
              <input aria-label="History from date" type="date" value={historyFromDate}
                onChange={(event) => setHistoryFromDate(event.target.value)} />
            </label>
            <label>To date
              <input aria-label="History to date" type="date" value={historyToDate}
                onChange={(event) => setHistoryToDate(event.target.value)} />
            </label>
            {(historySearch || historyFromDate || historyToDate) && <button type="button"
              className="doctor-open-button" onClick={() => {
                setHistorySearch('');
                setHistoryFromDate('');
                setHistoryToDate('');
              }}>Clear filters</button>}
          </div>
          {consultationHistoryLoading ? <p className="doctor-empty">Loading consultation history…</p>
            : consultationHistoryError ? <p className="doctor-empty">Consultation history could not be loaded.</p>
              : !doctorConsultationHistory.length ? <p className="doctor-empty">No consultation records are available yet.</p>
              : !filteredDoctorConsultationHistory.length
                ? <p className="doctor-empty">No consultation records match your search or date range.</p>
              : <div className="doctor-patient-history-table-wrap">
                <table className="doctor-patient-history-table" aria-label="Completed consultation history">
                  <thead><tr>
                    <th>Date and time</th><th>Patient</th><th>Patient ID</th><th>Symptoms</th><th>Diagnosis</th><th>Tests advised</th>
                    <th className="doctor-patient-history-actions-column">Actions</th>
                  </tr></thead>
                  <tbody>{filteredDoctorConsultationHistory.map((item) => {
                    const appointment = appointmentsById.get(item.appointmentId);
                    const tests = Array.isArray(item.labOrders)
                      ? item.labOrders
                      : String(item.labOrders || '').split(/\n|,/);
                    const printableRecord = {
                      ...item,
                      patientName: item.patientName || appointment?.patientName || 'Patient',
                      patientId: item.patientId || appointment?.patientId,
                      doctorName: item.doctorName || doctor?.doctorName,
                      doctorId: getDoctorDisplayId(item.doctorId, doctor),
                    };
                    const recordDate = item.createdAt || appointment?.date;
                    return <tr key={item.id}>
                      <td>{recordDate
                        ? new Date(recordDate).toLocaleString()
                        : 'Date not recorded'}</td>
                      <td>{item.patientName || appointment?.patientName || 'Patient'}</td>
                      <td>{item.patientId || appointment?.patientId || 'Not recorded'}</td>
                      <td>{item.symptoms || 'Not recorded'}</td>
                      <td>{item.diagnosis || 'Not recorded'}</td>
                      <td>{tests.map((test) => String(test || '').trim()).filter(Boolean).join(', ') || 'None'}</td>
                      <td className="doctor-patient-history-actions-column"><button type="button" className="doctor-open-button"
                        onClick={() => printConsultationSummary(printableRecord)}>Print visit</button></td>
                    </tr>;
                  })}</tbody>
                </table>
              </div>}
        </section> : <section className="doctor-main doctor-consultation-main" id="doctor-dashboard">
          {error && <div className="doctor-alert error" role="alert">{error}</div>}
          {success && <div className="doctor-alert success" role="status">{success}</div>}
          {draftPersistenceUnavailable && <div className="doctor-alert warning" role="status">
            Draft saving is unavailable on this server. You can complete the consultation to save it, but leaving now will discard these changes.
          </div>}
          {printableConsultation && <div className="doctor-alert success">
            Consultation details are saved and ready to share with the patient.
            <button type="button" className="doctor-open-button doctor-print-button"
              onClick={() => printConsultationSummary()}>Print consultation summary</button>
          </div>}
          {printablePrescription && <div className="doctor-alert success">
            Prescription is ready for the patient and has been sent to the pharmacy.
            <button type="button" className="doctor-open-button doctor-print-button" onClick={() => printPrescription()}>Print prescription</button>
          </div>}

          <div className="doctor-consultation-layout">
            <aside className="doctor-panel doctor-queue" id="today-appointments" aria-label="Patient appointment queue">
              <div className="doctor-panel-heading doctor-patient-list-heading">
                <div>
                <h2>Patient queue</h2>
                <p>Appointments assigned to your doctor profile.</p>
                </div>
                <label className="doctor-patient-search">Find patient or appointment
                  <input aria-label="Find patient" type="search" value={patientSearch}
                    onChange={(event) => setPatientSearch(event.target.value)}
                    placeholder="Name, ID, date, or reason" />
                </label>
              </div>
              {loading ? <p className="doctor-empty">Loading your appointment queue…</p>
                : !appointments.length ? <p className="doctor-empty">No appointments found for this doctor profile.</p>
                  : !filteredAppointments.length ? <p className="doctor-empty">No appointments match that search.</p>
                    : <div className="doctor-queue-list">
                      {filteredAppointments.map((appointment) => {
                        const patientName = appointment.patientName || 'Patient';
                        const status = appointment.appointmentStatus || 'pending';
                        const normalizedStatus = status.toLowerCase();
                        const queueStatus = normalizedStatus === 'completed'
                          ? 'Completed'
                          : ['pending', 'confirmed'].includes(normalizedStatus) ? 'Waiting' : status;
                        return <button key={appointment.id} type="button"
                          className={`doctor-queue-item${selectedAppointment?.id === appointment.id ? ' active' : ''}`}
                          aria-label={`Open patient ${patientName}`}
                          aria-pressed={selectedAppointment?.id === appointment.id}
                          onClick={() => selectAppointment(appointment)}>
                          <span className="doctor-queue-details">
                            <strong>{patientName}</strong>
                            <small>{appointment.patientId || 'Patient ID missing'} · {appointment.date || 'Date not set'}</small>
                            <small>{appointment.reason || 'Consultation'}{appointment.time ? ` · ${appointment.time}` : ''}</small>
                          </span>
                          <span className={`doctor-status${normalizedStatus === 'completed' ? ' complete' : ''}`}>
                            {queueStatus}
                          </span>
                        </button>;
                      })}
                    </div>}
            </aside>

            <section className="doctor-panel doctor-clinical-panel" id="patient-360" aria-label="Patient consultation workspace">
              <div className="doctor-print-current-view-toolbar">
                <button type="button" className="doctor-open-button doctor-print-current-view"
                  onClick={printCurrentView}>
                  <Printer size={15} aria-hidden="true" /> Print current view
                </button>
              </div>
              {!selectedAppointment ? <div className="doctor-patient-placeholder">
                  <ClipboardList size={28} aria-hidden="true" />
                  <h2>Select a patient</h2>
                  <p>Choose an appointment from the queue to review the patient record and start a consultation.</p>
                </div> : <>
                <div className="doctor-panel-heading doctor-selected-patient-heading">
                  <div className="doctor-selected-patient">
                    <div>
                      <h2>{patient360?.patient?.patientName || selectedAppointment.patientName || 'Patient'}</h2>
                      <p>{patient360?.patient?.patientAge || 'Age not recorded'} yrs, {patient360?.patient?.gender || 'Gender not recorded'}
                        {' · Reason: '}{selectedAppointment.reason || 'Consultation'}</p>
                    </div>
                  </div>
                  <div className="doctor-selected-patient-id">
                    <strong>{selectedAppointment.patientId || 'Patient ID missing'}</strong>
                    <span>Token at {selectedAppointment.time || 'Time not set'}</span>
                    <small>{selectedAppointment.date || 'Appointment date not set'}</small>
                  </div>
                </div>

                {!patient360 ? <p className="doctor-empty">Loading patient record…</p> : <>
                  {consultationCompleted && <div className="doctor-consultation-lock" role="status">
                    <span>Consultation completed. The prescription is locked.</span>
                    <div>
                      {selectedPatientConsultation && <button type="button" className="doctor-open-button"
                        onClick={() => printConsultationSummary({
                          ...selectedPatientConsultation,
                          patientName: patient360.patient.patientName,
                          patientId: selectedAppointment.patientId,
                          doctorName: selectedPatientConsultation.doctorName || doctor?.doctorName,
                          medicationPrescription: selectedPatientPrescription,
                        })}>Print visit</button>}
                      {selectedPatientPrescription && <button type="button" className="doctor-submit"
                        onClick={() => printPrescription(selectedPatientPrescription)}>Print prescription</button>}
                    </div>
                  </div>}
                  {consultationCancelled && <div className="doctor-consultation-lock cancelled" role="status">
                    Cancelled appointments cannot be completed.
                  </div>}

                  <form id="consultation" className="doctor-consultation-form doctor-reference-form" onSubmit={submitConsultation}>
                    <section className="doctor-reference-section doctor-wide">
                      <h2>Visit details</h2>
                      <div className="doctor-reference-body">
                        <div className="doctor-reference-grid">
                          <label>BP (mmHg)<input name="bloodPressure" placeholder="120/80" disabled={consultationLocked}
                            value={consultation.bloodPressure} onChange={updateConsultation} /></label>
                          <label>Pulse (bpm)<input name="pulse" placeholder="72" disabled={consultationLocked}
                            value={consultation.pulse} onChange={updateConsultation} /></label>
                          <label>Temperature (°F)<input name="temperature" placeholder="98.6" disabled={consultationLocked}
                            value={consultation.temperature} onChange={updateConsultation} /></label>
                          <label>Weight (kg)<input name="weight" placeholder="60" disabled={consultationLocked}
                            value={consultation.weight} onChange={updateConsultation} /></label>
                          <label>Oxygen saturation (%)<input name="oxygenSaturation" placeholder="98" disabled={consultationLocked}
                            value={consultation.oxygenSaturation} onChange={updateConsultation} /></label>
                          <label className="doctor-field-wide">Symptoms<textarea name="symptoms" rows="2"
                            disabled={consultationLocked} value={consultation.symptoms} onChange={updateConsultation} /></label>
                          <label className="doctor-field-wide">Diagnosis<input required name="diagnosis"
                            disabled={consultationLocked} value={consultation.diagnosis} onChange={updateConsultation} /></label>
                        </div>
                      </div>
                    </section>

                    <section className="doctor-reference-section doctor-wide doctor-medication-prescriber" aria-label="Medicine prescription">
                      <div className="doctor-reference-section-heading">
                        <div><h2>Medicines</h2><p>Select from available pharmacy stock and add the prescription instructions.</p></div>
                        <button type="button" className="doctor-open-button" onClick={addMedicationOrder}
                          disabled={consultationLocked || !medicationCatalog.length}>Add medicine</button>
                      </div>
                      <div className="doctor-medication-filter">
                        <label>Medicine department<select disabled={consultationLocked} value={medicationDepartment}
                          onChange={(event) => setMedicationDepartment(event.target.value)}>
                          <option>All departments</option>{departments.map((department) => <option key={department}>{department}</option>)}
                        </select></label>
                        {!medicationCatalog.length && <p>No in-stock, unexpired medicines are available in the pharmacy catalog.</p>}
                      </div>
                      <div className="doctor-medication-table-scroll">
                        <table className="doctor-medication-table">
                          <thead><tr><th>Medicine</th><th>Dose / route</th><th>Frequency</th><th>Days</th><th>Qty</th><th>Timing</th><th /></tr></thead>
                          <tbody>{medicationOrders.length ? medicationOrders.map((order, index) => (
                            <tr key={`medicine-${index}`}>
                              <td><select aria-label={`Medicine ${index + 1}`} required disabled={consultationLocked}
                                value={order.medicationId} onChange={(event) => updateMedicationOrder(index, 'medicationId', event.target.value)}>
                                <option value="">Select medicine</option>{availableMedications.map((item) => <option key={item.id} value={item.id}>
                                  {item.name}{item.strength ? ` · ${item.strength}` : ''}{item.dosageForm ? ` · ${item.dosageForm}` : ''} · stock {item.quantityAvailable}
                                </option>)}</select></td>
                              <td><div className="doctor-medication-dose-group">
                                <input aria-label={`Dose ${index + 1}`} required placeholder="500 mg" disabled={consultationLocked}
                                  value={order.dose} onChange={(event) => updateMedicationOrder(index, 'dose', event.target.value)} />
                                <select aria-label={`Route ${index + 1}`} disabled={consultationLocked} value={order.route}
                                  onChange={(event) => updateMedicationOrder(index, 'route', event.target.value)}>
                                  {['Oral', 'Topical', 'Intravenous', 'Intramuscular', 'Inhalation', 'Ophthalmic', 'Other'].map((route) => <option key={route}>{route}</option>)}
                                </select>
                              </div></td>
                              <td><input aria-label={`Frequency ${index + 1}`} required placeholder="1-0-1 or SOS"
                                disabled={consultationLocked} value={order.frequency}
                                onChange={(event) => updateMedicationOrder(index, 'frequency', event.target.value)} /></td>
                              <td><input aria-label={`Duration ${index + 1}`} required placeholder="5 days" disabled={consultationLocked}
                                value={order.duration} onChange={(event) => updateMedicationOrder(index, 'duration', event.target.value)} /></td>
                              <td><input aria-label={`Quantity ${index + 1}`} required type="number" min="1" disabled={consultationLocked}
                                value={order.quantity} onChange={(event) => updateMedicationOrder(index, 'quantity', event.target.value)} /></td>
                              <td><input aria-label={`Instructions ${index + 1}`} placeholder="After food" disabled={consultationLocked}
                                value={order.instructions} onChange={(event) => updateMedicationOrder(index, 'instructions', event.target.value)} /></td>
                              <td>{!consultationLocked && <button type="button" className="doctor-remove-medication"
                                aria-label={`Remove medicine ${index + 1}`}
                                onClick={() => setMedicationOrders((current) => current.filter((_, orderIndex) => orderIndex !== index))}>×</button>}</td>
                            </tr>
                          )) : <tr><td className="doctor-medication-empty" colSpan="7">
                            {consultationLocked ? 'No medicines were prescribed for this visit.' : 'Add a medicine from the pharmacy catalog, if needed.'}
                          </td></tr>}</tbody>
                        </table>
                      </div>
                    </section>

                    <section className="doctor-reference-section doctor-wide doctor-lab-orders">
                      <h2>Tests advised</h2>
                      <div className="doctor-reference-body">
                        {!consultationLocked && <>
                          <div className="doctor-test-suggestions">
                            {labOrderSuggestions.map((order) => <button key={order} type="button"
                              aria-label={`Add ${order}`} onClick={() => addLabOrder(order)}>+ {order}</button>)}
                          </div>
                          <div className="doctor-lab-order-entry">
                            <label htmlFor="doctor-lab-order-input">Type a test name</label>
                            <div>
                              <input id="doctor-lab-order-input" value={labOrderInput}
                                onChange={(event) => setLabOrderInput(event.target.value)}
                                onKeyDown={(event) => {
                                  if (event.key === 'Enter') {
                                    event.preventDefault();
                                    addLabOrder(labOrderInput);
                                  }
                                }} placeholder="Enter test name" />
                              <button type="button" className="doctor-open-button" disabled={!labOrderInput.trim()}
                                onClick={() => addLabOrder(labOrderInput)}>Add test</button>
                            </div>
                          </div>
                        </>}
                        <div className="doctor-selected-tests" aria-label="Selected tests">
                          {consultation.labOrders.split(/\n|,/).map((order) => order.trim()).filter(Boolean).map((order) => (
                            <span className="doctor-test-tag" key={order}>{order}
                              {!consultationLocked && <button type="button" aria-label={`Remove test ${order}`}
                                onClick={() => removeLabOrder(order)}>×</button>}
                            </span>
                          ))}
                          {!consultation.labOrders.trim() && <p>No tests advised.</p>}
                        </div>
                      </div>
                    </section>

                    <section className="doctor-reference-section doctor-wide">
                      <h2>Advice and follow-up</h2>
                      <div className="doctor-reference-body doctor-reference-grid">
                        <label className="doctor-field-wide">Advice for patient<textarea rows="2" name="prescription"
                          disabled={consultationLocked} value={consultation.prescription} onChange={updateConsultation} /></label>
                        <label>Follow-up date<input type="date" name="followUpDate" disabled={consultationLocked}
                          value={consultation.followUpDate} onChange={updateConsultation} /></label>
                        <label className="doctor-field-wide">Doctor notes<textarea rows="2" name="doctorNotes"
                          disabled={consultationLocked} value={consultation.doctorNotes} onChange={updateConsultation} /></label>
                      </div>
                    </section>

                    <div className="doctor-form-actions doctor-reference-actions doctor-wide">
                      {consultationLocked
                        ? <span>{consultationCompleted ? 'This saved visit is read-only.' : 'This appointment cannot be completed.'}</span>
                        : <><span>Nothing is final until you complete the consultation.</span>
                          <button type="button" className="doctor-open-button"
                            onClick={saveConsultationDraft} disabled={saving || !patient360 || !consultationDraftId
                              || draftPersistenceUnavailable}>
                            {saving ? 'Saving…' : 'Save draft'}
                          </button>
                          <button className="doctor-submit" disabled={saving || !patient360}>
                            {saving ? 'Saving consultation…' : 'Complete consultation'}
                          </button></>}
                    </div>
                  </form>

                  <details className="doctor-history doctor-history-disclosure">
                    <summary>Previous visit history</summary>
                    <div className="doctor-history-content">
                      <section>
                        <h3>Medication prescription history</h3>
                        {patient360.prescriptions?.length
                          ? patient360.prescriptions.map((prescription) => <article key={prescription.id}>
                            <strong>{prescription.diagnosis || 'Medication prescription'}</strong>
                            <span>{prescription.createdAt ? new Date(prescription.createdAt).toLocaleString() : 'Date not recorded'}</span>
                            <p>Prescribed by {prescription.doctorName || 'Doctor'}</p>
                            {prescription.medications?.map((item, index) => <p key={`${item.medicationId}-${index}`}>
                              {item.name} — {item.dose}, {item.route}, {item.frequency} for {item.duration}; quantity {item.quantity}
                            </p>)}
                            <button type="button" className="doctor-open-button" onClick={() => printPrescription(prescription)}>
                              Print prescription
                            </button>
                          </article>)
                          : <p>No medication prescription history is available.</p>}
                      </section>
                      <section>
                        <h3>Medical history</h3>
                        {patient360.consultations?.length
                          ? patient360.consultations.map((item) => <article key={item.id}>
                            <strong>{item.diagnosis}</strong><span>{new Date(item.createdAt).toLocaleString()}</span>
                            {item.symptoms && <p>Symptoms: {item.symptoms}</p>}
                            {item.prescription && <p>Prescription: {item.prescription}</p>}
                            {item.doctorNotes && <p>Notes: {item.doctorNotes}</p>}
                          </article>)
                          : <p>No prior consultation records are available.</p>}
                        {patient360.patient.patientPrescription && <article>
                          <strong>Existing patient prescription</strong>
                          <p>{patient360.patient.patientPrescription}</p>
                        </article>}
                      </section>
                    </div>
                  </details>
                </>}
              </>}
            </section>
          </div>
          {printablePrescription && <section className="printable-prescription" aria-label="Printable medication prescription">
            <header><div className="print-brand"><BrandLogo alt="Medora AI" /><strong>MEDCARE HOSPITAL</strong></div><span>Medication prescription</span></header>
            <table className="print-prescription-details"><tbody>
              <tr><th scope="row">PATIENT</th><td>{printablePrescription.patientName || selectedAppointment?.patientName || 'Not recorded'}</td></tr>
              <tr><th scope="row">PATIENT ID</th><td>{printablePrescription.patientId || selectedAppointment?.patientId || 'Not recorded'}</td></tr>
              <tr><th scope="row">DOCTOR</th><td>{printablePrescription.doctorName || doctor?.doctorName || 'Not recorded'}</td></tr>
              <tr><th scope="row">DOCTOR ID</th><td>{getDoctorDisplayId(printablePrescription.doctorId, doctor)}</td></tr>
              <tr><th scope="row">VISIT DATE</th><td>{formatPrintDate(printablePrescription.createdAt)}</td></tr>
              <tr><th scope="row">DIAGNOSIS</th><td>{printablePrescription.diagnosis || 'Not recorded'}</td></tr>
            </tbody></table>
            <h2>Medicines</h2>
            <table><thead><tr><th>Medicine</th><th>Dose / route</th><th>Frequency</th><th>Duration</th><th>Qty</th><th>Instructions</th></tr></thead>
              <tbody>{printablePrescription.medications?.map((item, index) => <tr key={`${item.medicationId}-${index}`}>
                <td>{item.name} {[item.strength, item.dosageForm].filter(Boolean).join(' · ')}</td>
                <td>{item.dose} · {item.route}</td><td>{item.frequency}</td><td>{item.duration}</td>
                <td>{item.quantity}</td><td>{item.instructions || '—'}</td>
              </tr>)}</tbody>
            </table>
            <p className="print-prescription-footer">Please follow the prescribed directions and contact your doctor if you have questions.</p>
          </section>}
        </section>}
    </main>
  );
}
