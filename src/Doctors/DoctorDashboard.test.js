import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { apiFetch } from '../API/api';
import { api as payrollApi } from '../payrollDesk/payrollApi';
import DoctorDashboard from './DoctorDashboard';

jest.mock('../API/api', () => ({ apiFetch: jest.fn() }));
jest.mock('../payrollDesk/payrollApi', () => ({ api: {
  downloadMyPayslip: jest.fn(),
  myLeaveRequests: jest.fn().mockResolvedValue([]),
  requestMyLeave: jest.fn(),
  myShiftAttendance: jest.fn().mockResolvedValue([]),
  updateShiftAttendance: jest.fn(),
  myOvertimeRequests: jest.fn().mockResolvedValue([]),
  myOvertimeAllowance: jest.fn().mockResolvedValue({
    employeeRole: 'Doctor', dailyAllowance: 10000, configured: true,
  }),
  myOvertimeBankDetails: jest.fn().mockResolvedValue({
    bank: 'Example Bank', bankAccountNumber: '123456789012', ifscCode: 'HDFC0001234', configured: true,
  }),
  saveMyOvertimeBankDetails: jest.fn(),
  requestOvertime: jest.fn(),
} }));
jest.mock('react-router-dom', () => ({
  useNavigate: () => jest.fn(),
}), { virtual: true });

const appointment = {
  id: 'appointment-1',
  patientId: 'PT-123',
  patientName: 'Aadi Patient',
  doctor: 'Dr. Example',
  date: '2026-10-02',
  time: '09:30',
  reason: 'Follow-up',
  appointmentStatus: 'confirmed',
};

afterEach(() => {
  jest.restoreAllMocks();
  jest.clearAllMocks();
  window.history.replaceState(null, '', '/');
});

beforeEach(() => {
  payrollApi.myLeaveRequests.mockResolvedValue([]);
  payrollApi.myShiftAttendance.mockResolvedValue([]);
  payrollApi.myOvertimeRequests.mockResolvedValue([]);
  payrollApi.myOvertimeAllowance.mockResolvedValue({
    employeeRole: 'Doctor', dailyAllowance: 10000, configured: true,
  });
  payrollApi.myOvertimeBankDetails.mockResolvedValue({
    bank: 'Example Bank', bankAccountNumber: '123456789012', ifscCode: 'HDFC0001234', configured: true,
  });
  payrollApi.requestOvertime.mockResolvedValue({});
});

test('doctor reviews a linked patient and completes a consultation using persisted clinical fields', async () => {
  apiFetch.mockImplementation(async (path, options = {}) => {
    if (path === '/doctor-portal/dashboard') {
      return {
        ok: true,
        json: async () => ({
          doctor: {
            id: 'doctor-1',
            employeeId: 'DT-B5173AB8',
            doctorName: 'Dr. Example',
            doctorSpecialistName: 'Cardiology',
          },
          appointments: [appointment],
          waitingCount: 1,
          followUpCount: 1,
          fromDate: '2026-10-02',
        }),
      };
    }
    if (path === '/doctor-portal/medications') {
      return {
        ok: true,
        json: async () => [{
          id: 'med-1',
          name: 'Amoxicillin',
          department: 'Pediatrics',
          strength: '250 mg',
          dosageForm: 'Capsule',
          quantityAvailable: 30,
        }],
      };
    }
    if (path === '/staff/shifts/mine') return { ok: true, json: async () => [] };
    if (path === '/doctor-portal/patients/PT-123') {
      return {
        ok: true,
        json: async () => ({
          patient: { patientId: 'PT-123', patientName: 'Aadi Patient', patientAge: '38', gender: 'Other' },
          consultations: [{ id: 'history-1', diagnosis: 'Prior condition', createdAt: '2026-09-01T10:00:00Z' }],
        }),
      };
    }
    if (path === '/doctor-portal/consultations/drafts' && options.method === 'POST') {
      return { ok: true, json: async () => ({ id: 'draft-1', status: 'DRAFT' }) };
    }
    if (path === '/doctor-portal/consultations/drafts/draft-1' && options.method === 'PUT') {
      return { ok: true, json: async () => ({ id: 'draft-1', status: 'DRAFT' }) };
    }
    if (path === '/doctor-portal/consultations' && !options.method) {
      return {
        ok: true,
        json: async () => [{
          id: 'consultation-history-1',
          appointmentId: appointment.id,
          patientId: appointment.patientId,
          createdAt: '2026-10-02T10:00:00Z',
          symptoms: 'Headache',
          diagnosis: 'Tension headache',
          labOrders: ['CBC'],
          doctorName: 'Dr. Example',
        }],
      };
    }
    if (path === '/doctor-portal/consultations/drafts/draft-1/complete' && options.method === 'POST') {
      return {
        ok: true,
        json: async () => ({
          consultation: {
            id: 'consultation-1',
            createdAt: '2026-10-02T10:00:00Z',
            symptoms: 'Headache',
            bloodPressure: '120/80 mmHg',
            diagnosis: 'Tension headache',
            prescription: 'Rest and hydration',
            labOrders: ['CBC', 'CRP'],
            doctorNotes: 'Review if symptoms persist',
            followUpDate: '2026-10-09',
          },
          medicationPrescription: {
            id: 'rx-1',
            patientName: 'Aadi Patient',
            patientId: 'PT-123',
            doctorName: 'Dr. Example',
            diagnosis: 'Tension headache',
            medications: [{
              medicationId: 'med-1',
              name: 'Amoxicillin',
              strength: '250 mg',
              dosageForm: 'Capsule',
              dose: '1 capsule',
              route: 'Oral',
              frequency: 'Twice daily',
              duration: '5 days',
              quantity: 10,
            }],
          },
        }),
      };
    }
    if (path === '/users/logout') return { ok: true, json: async () => ({}) };
    throw new Error(`Unexpected API request: ${path}`);
  });

  render(<DoctorDashboard />);
  expect(await screen.findByText('Dr. Example')).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Patient queue' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Consultation' })).toHaveAttribute('href', '#doctor-dashboard');
  expect(screen.queryByRole('link', { name: 'Clinical notes' })).not.toBeInTheDocument();
  expect(screen.queryByRole('link', { name: 'Patients' })).not.toBeInTheDocument();
  expect(screen.queryByRole('link', { name: 'My payroll' })).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Download payslip' })).toHaveAttribute('href', '#doctor-payslips');
  expect(screen.getByRole('button', { name: 'Open patient Aadi Patient' })).toHaveTextContent('2026-10-02');
  fireEvent.click(screen.getByRole('button', { name: 'Open patient Aadi Patient' }));

  expect(await screen.findByText('Prior condition')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('link', { name: 'Patient page' }));
  expect(await screen.findByRole('heading', { name: 'Patient consultation history' })).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: 'Patient queue' })).not.toBeInTheDocument();
  expect(await screen.findByRole('table', { name: 'Completed consultation history' })).toBeInTheDocument();
  expect(screen.getByText('Aadi Patient')).toBeInTheDocument();
  expect(screen.getByText('Tension headache')).toBeInTheDocument();
  const nativePrint = jest.spyOn(window, 'print').mockImplementation(() => {});
  fireEvent.click(screen.getByRole('button', { name: 'Print consultation table' }));
  expect(nativePrint).toHaveBeenCalledTimes(1);
  expect(document.documentElement).toHaveAttribute('data-doctor-print-view', 'patient');
  fireEvent(window, new Event('afterprint'));
  expect(document.documentElement).not.toHaveAttribute('data-doctor-print-view');
  expect(screen.getByRole('button', { name: 'Print visit' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('link', { name: 'Consultation' }));
  fireEvent.click(screen.getByRole('button', { name: 'Print current view' }));
  expect(nativePrint).toHaveBeenCalledTimes(2);
  expect(document.documentElement).toHaveAttribute('data-doctor-print-view', 'consultation');
  fireEvent(window, new Event('afterprint'));
  expect(document.documentElement).not.toHaveAttribute('data-doctor-print-view');
  nativePrint.mockRestore();
  expect(screen.queryByRole('heading', { name: 'Patient consultation history' })).not.toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Visit details' })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Medicines' })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Tests advised' })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Advice and follow-up' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Open patient Aadi Patient' })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.queryByRole('link', { name: 'Clinical notes' })).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Symptoms'), { target: { value: 'Headache' } });
  fireEvent.change(screen.getByLabelText('BP (mmHg)'), { target: { value: '120/80 mmHg' } });
  fireEvent.change(screen.getByLabelText('Diagnosis'), { target: { value: 'Tension headache' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
  await waitFor(() => expect(apiFetch).toHaveBeenCalledWith(
    '/doctor-portal/consultations/drafts/draft-1', expect.objectContaining({ method: 'PUT' })));
  expect(await screen.findByRole('status')).toHaveTextContent('Draft saved for Aadi Patient.');
  fireEvent.change(screen.getByLabelText('Advice for patient'), { target: { value: 'Rest and hydration' } });
  fireEvent.click(screen.getByRole('button', { name: 'Add medicine' }));
  fireEvent.change(screen.getByLabelText('Medicine 1'), { target: { value: 'med-1' } });
  fireEvent.change(screen.getByLabelText('Dose 1'), { target: { value: '1 capsule' } });
  fireEvent.change(screen.getByLabelText('Frequency 1'), { target: { value: 'Twice daily' } });
  fireEvent.change(screen.getByLabelText('Duration 1'), { target: { value: '5 days' } });
  fireEvent.change(screen.getByLabelText('Quantity 1'), { target: { value: '10' } });
  fireEvent.click(screen.getByRole('button', { name: 'Add Complete Blood Count (CBC)' }));
  fireEvent.click(screen.getByRole('button', { name: 'Add X-ray' }));
  fireEvent.change(screen.getByLabelText('Doctor notes'), { target: { value: 'Review if symptoms persist' } });
  fireEvent.click(screen.getByRole('button', { name: 'Complete consultation' }));

  await waitFor(() => expect(apiFetch).toHaveBeenCalledWith(
    '/doctor-portal/consultations/drafts/draft-1/complete', expect.anything()));
  const [, request] = apiFetch.mock.calls.find(([path, options]) =>
    path === '/doctor-portal/consultations/drafts/draft-1/complete' && options?.method === 'POST');
  expect(request.method).toBe('POST');
  expect(JSON.parse(request.body)).toEqual({
    symptoms: 'Headache',
    bloodPressure: '120/80 mmHg',
    pulse: '',
    temperature: '',
    oxygenSaturation: '',
    weight: '',
    diagnosis: 'Tension headache',
    prescription: 'Rest and hydration',
    labOrders: ['Complete Blood Count (CBC)', 'X-ray'],
    doctorNotes: 'Review if symptoms persist',
    followUpDate: '',
    appointmentId: 'appointment-1',
    medicationOrders: [{
      medicationId: 'med-1',
      dose: '1 capsule',
      route: 'Oral',
      frequency: 'Twice daily',
      duration: '5 days',
      quantity: 10,
      instructions: '',
    }],
  });
  expect(await screen.findByRole('status')).toHaveTextContent('Consultation saved for Aadi Patient');
  const printWindow = {
    document: { open: jest.fn(), write: jest.fn(), close: jest.fn() },
    focus: jest.fn(),
    setTimeout: jest.fn((callback) => callback()),
    print: jest.fn(),
    close: jest.fn(),
  };
  const openPrintWindow = jest.spyOn(window, 'open').mockReturnValue(printWindow);
  fireEvent.click(await screen.findByRole('button', { name: 'Print consultation summary' }));
  expect(printWindow.document.write).toHaveBeenCalledWith(expect.stringContaining('Symptoms'));
  expect(printWindow.document.write).toHaveBeenCalledWith(expect.stringContaining('Headache'));
  expect(printWindow.document.write).toHaveBeenCalledWith(expect.stringContaining('Review if symptoms persist'));
  expect(printWindow.document.write).toHaveBeenCalledWith(expect.stringContaining('Amoxicillin'));
  const consultationMarkup = printWindow.document.write.mock.calls[0][0];
  expect(consultationMarkup).toContain('<table class="details">');
  expect(consultationMarkup).toContain('<th scope="row">PATIENT</th>');
  expect(consultationMarkup).toContain('<th scope="row">DOCTOR ID</th><td>DT-B5173AB8</td>');
  expect(consultationMarkup).not.toContain('<td>doctor-1</td>');
  expect(consultationMarkup).toMatch(/<th scope="row">VISIT DATE<\/th><td>\d{2}\/\d{2}\/\d{4}, \d{2}:\d{2}:\d{2}<\/td>/);
  fireEvent.click(await screen.findByRole('button', { name: 'Print prescription' }));
  expect(openPrintWindow).toHaveBeenCalledWith('', '_blank');
  expect(printWindow.document.write).toHaveBeenCalledWith(expect.stringContaining('MEDCARE HOSPITAL'));
  expect(printWindow.document.write).toHaveBeenCalledWith(expect.stringContaining('Aadi Patient'));
  expect(printWindow.document.write).toHaveBeenCalledWith(expect.stringContaining('Amoxicillin'));
  expect(printWindow.print).toHaveBeenCalled();
});

test('keeps consultations available when the running backend does not expose draft endpoints', async () => {
  apiFetch.mockImplementation(async (path, options = {}) => {
    if (path === '/doctor-portal/dashboard') {
      return { ok: true, json: async () => ({
        doctor: { id: 'doctor-1', doctorName: 'Dr. Example' },
        appointments: [appointment],
        waitingCount: 1,
        followUpCount: 0,
      }) };
    }
    if (path === '/doctor-portal/medications') return { ok: true, json: async () => [] };
    if (path === '/staff/shifts/mine') return { ok: true, json: async () => [] };
    if (path === '/doctor-portal/patients/PT-123') {
      return { ok: true, json: async () => ({
        patient: { patientId: 'PT-123', patientName: 'Aadi Patient' },
        consultations: [],
        prescriptions: [],
      }) };
    }
    if (path === '/doctor-portal/consultations/drafts' && options.method === 'POST') {
      return { ok: false, status: 404, json: async () => ({}) };
    }
    if (path === '/doctor-portal/consultations' && options.method === 'POST') {
      return { ok: true, json: async () => ({
        consultation: { id: 'consultation-1', diagnosis: 'Tension headache' },
      }) };
    }
    throw new Error(`Unexpected API request: ${path}`);
  });

  render(<DoctorDashboard />);
  fireEvent.click(await screen.findByRole('button', { name: 'Open patient Aadi Patient' }));

  expect(await screen.findByRole('status')).toHaveTextContent(
    'Draft saving is unavailable on this server.',
  );
  expect(screen.getByRole('button', { name: 'Save draft' })).toBeDisabled();
  fireEvent.change(await screen.findByLabelText('Diagnosis'), { target: { value: 'Tension headache' } });
  fireEvent.click(screen.getByRole('button', { name: 'Complete consultation' }));

  await waitFor(() => expect(apiFetch).toHaveBeenCalledWith(
    '/doctor-portal/consultations', expect.objectContaining({ method: 'POST' }),
  ));
  expect(await screen.findByText('Consultation saved for Aadi Patient.')).toBeInTheDocument();
});

test('direct patient-page link shows an empty state when no consultation records are available', async () => {
  apiFetch.mockImplementation(async (path) => {
    if (path === '/doctor-portal/dashboard') {
      return { ok: true, json: async () => ({
        doctor: { id: 'doctor-1', doctorName: 'Dr. Example' },
        appointments: [],
        waitingCount: 0,
        followUpCount: 0,
      }) };
    }
    if (path === '/doctor-portal/medications') return { ok: true, json: async () => [] };
    if (path === '/staff/shifts/mine') return { ok: true, json: async () => [] };
    if (path === '/doctor-portal/consultations') return { ok: true, json: async () => [] };
    throw new Error(`Unexpected API request: ${path}`);
  });
  window.history.replaceState(null, '', '/DoctorDashboard#doctor-patient-view');

  render(<DoctorDashboard />);

  expect(await screen.findByRole('heading', { name: 'Patient consultation history' })).toBeInTheDocument();
  expect(await screen.findByText('No consultation records are available yet.')).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: 'Patient queue' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Complete consultation' })).not.toBeInTheDocument();
  expect(apiFetch).toHaveBeenCalledWith('/doctor-portal/consultations');
});

test('falls back to patient records after a history endpoint 405 and filters by date and search', async () => {
  const consultation = {
    id: 'consultation-history-1',
    appointmentId: 'appointment-history-1',
    patientId: 'PT-123',
    patientName: 'Aadi Patient',
    createdAt: '2026-10-02T10:00:00Z',
    symptoms: 'Headache',
    diagnosis: 'Tension headache',
    labOrders: ['CBC'],
  };
  apiFetch.mockImplementation(async (path) => {
    if (path === '/doctor-portal/dashboard') {
      return { ok: true, json: async () => ({
        doctor: { id: 'doctor-1', doctorName: 'Dr. Example' },
        appointments: [{
          ...appointment,
          id: 'appointment-history-1',
          patientId: 'PT-123',
          patientName: 'Aadi Patient',
          date: '2026-10-02',
        }],
        waitingCount: 0,
        followUpCount: 0,
      }) };
    }
    if (path === '/doctor-portal/medications') return { ok: true, json: async () => [] };
    if (path === '/staff/shifts/mine') return { ok: true, json: async () => [] };
    if (path === '/doctor-portal/consultations') {
      return { ok: false, status: 405, json: async () => ({ message: 'Method not allowed' }) };
    }
    if (path === '/doctor-portal/patients/PT-123') {
      return { ok: true, json: async () => ({
        patient: { patientId: 'PT-123', patientName: 'Aadi Patient' },
        consultations: [consultation],
      }) };
    }
    throw new Error(`Unexpected API request: ${path}`);
  });
  window.history.replaceState(null, '', '/DoctorDashboard#doctor-patient-view');

  render(<DoctorDashboard />);

  expect(await screen.findByRole('table', { name: 'Completed consultation history' })).toBeInTheDocument();
  expect(screen.getByText('Tension headache')).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('History from date'), { target: { value: '2026-10-03' } });
  expect(await screen.findByText('No consultation records match your search or date range.')).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('History from date'), { target: { value: '2026-10-02' } });
  fireEvent.change(screen.getByLabelText('Search consultation records'), { target: { value: 'CBC' } });
  expect(screen.getByText('Tension headache')).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Search consultation records'), { target: { value: 'not found' } });
  expect(await screen.findByText('No consultation records match your search or date range.')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
  expect(await screen.findByText('Tension headache')).toBeInTheDocument();
});

test('explains when a restarted backend has expired the doctor session', async () => {
  apiFetch.mockResolvedValue({
    ok: false,
    status: 401,
    json: async () => ({ error: 'Unauthorized' }),
  });

  render(<DoctorDashboard />);

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Your doctor session has expired. Please sign in again.',
  );
});

test('keeps the doctor name and assigned patients visible when Payroll attendance is unavailable', async () => {
  apiFetch.mockImplementation(async (path) => {
    if (path === '/doctor-portal/dashboard') {
      return {
        ok: true,
        json: async () => ({
          doctor: { id: 'doctor-1', doctorName: 'Dr. Example' },
          appointments: [appointment],
          waitingCount: 1,
          followUpCount: 0,
        }),
      };
    }
    if (path === '/doctor-portal/medications') {
      return { ok: true, json: async () => [] };
    }
    throw new Error(`Unexpected API request: ${path}`);
  });
  payrollApi.myShiftAttendance.mockRejectedValue(new Error('Payroll attendance is unavailable'));

  render(<DoctorDashboard />);

  expect(await screen.findByText('Dr. Example')).toBeInTheDocument();
  expect(await screen.findByRole('button', { name: /Aadi Patient/ })).toBeInTheDocument();
  expect(await screen.findByRole('alert')).toHaveTextContent('Payroll attendance is unavailable');
});

test('shows the linked doctor ID and department and searches only assigned patients', async () => {
  apiFetch.mockImplementation(async (path) => {
    if (path === '/doctor-portal/dashboard') {
      return {
        ok: true,
        json: async () => ({
          doctor: {
            id: 'doctor-profile-1',
            employeeId: 'DT-12345678',
            doctorName: 'Dr. Example',
            doctorDestination: 'Cardiology',
          },
          appointments: [
            appointment,
            { ...appointment, id: 'appointment-2', patientId: 'PT-456', patientName: 'Second Patient' },
          ],
          waitingCount: 2,
          followUpCount: 0,
          fromDate: '2026-10-02',
        }),
      };
    }
    if (path === '/doctor-portal/medications') {
      return { ok: true, json: async () => [] };
    }
    if (path === '/staff/shifts/mine') return { ok: true, json: async () => [] };
    throw new Error(`Unexpected API request: ${path}`);
  });

  render(<DoctorDashboard />);

  expect(await screen.findByText('DT-12345678')).toBeInTheDocument();
  expect(screen.getByText('Cardiology')).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Patient queue' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Aadi Patient/ })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Second Patient/ })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Apply overtime' })).toHaveAttribute(
    'href', '#doctor-overtime',
  );

  fireEvent.change(screen.getByRole('searchbox', { name: 'Find patient' }), {
    target: { value: 'pt-456' },
  });

  expect(screen.queryByRole('button', { name: /Aadi Patient/ })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Second Patient/ })).toBeInTheDocument();
});

test('doctor can check in and submit an overtime request from the doctor workspace', async () => {
  const date = new Date();
  const today = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const shift = {
    id: 'shift-1',
    shiftDate: today,
    startTime: '08:00',
    endTime: '16:00',
    department: 'Cardiology',
    status: 'SCHEDULED',
  };
  apiFetch.mockImplementation(async (path, options = {}) => {
    if (path === '/doctor-portal/dashboard') {
      return { ok: true, json: async () => ({
        doctor: { id: 'doctor-1', doctorName: 'Dr. Example' },
        appointments: [appointment],
        waitingCount: 1,
        followUpCount: 0,
      }) };
    }
    if (path === '/doctor-portal/medications') return { ok: true, json: async () => [] };
    throw new Error(`Unexpected API request: ${path}`);
  });
  payrollApi.myShiftAttendance.mockResolvedValue([shift]);
  payrollApi.updateShiftAttendance.mockResolvedValue({ ...shift, status: 'ON_DUTY' });

  render(<DoctorDashboard />);

  fireEvent.click(await screen.findByRole('link', { name: 'Attendance & leave' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Check in' }));

  await waitFor(() => expect(payrollApi.updateShiftAttendance).toHaveBeenCalledWith(
    'shift-1', 'check-in',
  ));
  expect(await screen.findByText('Shift check-in recorded.')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Check in' })).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Apply overtime' })).toHaveAttribute(
    'href', '#doctor-overtime',
  );

  fireEvent.click(screen.getByRole('link', { name: 'Apply overtime' }));
  expect(await screen.findByRole('heading', { name: 'Apply for overtime' })).toBeInTheDocument();
  fireEvent.change(screen.getByRole('textbox', { name: 'Reason' }), {
    target: { value: 'Emergency shift coverage' },
  });
  fireEvent.change(screen.getByRole('spinbutton', { name: 'Hours worked' }), {
    target: { value: '2' },
  });
  fireEvent.change(screen.getByLabelText('Overtime date'), {
    target: { value: today },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Submit overtime request' }));

  await waitFor(() => expect(payrollApi.requestOvertime).toHaveBeenCalledWith({
    overtimeDate: today,
    hours: 2,
    reason: 'Emergency shift coverage',
  }));
  expect(await screen.findByRole('status')).toHaveTextContent('Overtime request sent to Payroll for approval.');
});

test('doctor can review and print an earlier prescription for an assigned patient', async () => {
  apiFetch.mockImplementation(async (path, options = {}) => {
    if (path === '/doctor-portal/dashboard') {
      return { ok: true, json: async () => ({
        doctor: { id: 'doctor-1', employeeId: 'DT-B5173AB8', doctorName: 'Dr. Example' },
        appointments: [appointment],
        waitingCount: 1,
        followUpCount: 0,
      }) };
    }
    if (path === '/doctor-portal/medications') return { ok: true, json: async () => [] };
    if (path === '/staff/shifts/mine') return { ok: true, json: async () => [] };
    if (path === '/doctor-portal/patients/PT-123') {
      return { ok: true, json: async () => ({
        patient: { patientId: 'PT-123', patientName: 'Aadi Patient' },
        consultations: [],
        prescriptions: [{
          id: 'rx-old',
          patientId: 'PT-123',
          patientName: 'Aadi Patient',
          doctorName: 'Dr. Example',
          diagnosis: 'Earlier diagnosis',
          createdAt: '2026-09-01T10:00:00Z',
          medications: [{
            medicationId: 'med-old',
            name: 'Previously prescribed medicine',
            dose: '1 tablet',
            route: 'Oral',
            frequency: 'Daily',
            duration: '5 days',
            quantity: 5,
          }],
        }],
      }) };
    }
    if (path === '/doctor-portal/consultations/drafts' && options?.method === 'POST') {
      return { ok: true, json: async () => ({ id: 'draft-2', status: 'DRAFT' }) };
    }
    throw new Error(`Unexpected API request: ${path}`);
  });
  const printWindow = {
    document: { open: jest.fn(), write: jest.fn(), close: jest.fn() },
    focus: jest.fn(),
    setTimeout: jest.fn((callback) => callback()),
    print: jest.fn(),
    close: jest.fn(),
  };
  jest.spyOn(window, 'open').mockReturnValue(printWindow);

  render(<DoctorDashboard />);
  fireEvent.click(await screen.findByRole('button', { name: 'Open patient Aadi Patient' }));

  await waitFor(() => expect(apiFetch).toHaveBeenCalledWith('/doctor-portal/patients/PT-123'));
  expect(await screen.findByRole('heading', { name: 'Medication prescription history' })).toBeInTheDocument();
  expect(await screen.findByText(/Previously prescribed medicine/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Print prescription' }));

  expect(printWindow.document.write).toHaveBeenCalledWith(expect.stringContaining('Earlier diagnosis'));
  expect(printWindow.document.write).toHaveBeenCalledWith(expect.stringContaining('Previously prescribed medicine'));
  expect(printWindow.document.write).toHaveBeenCalledWith(expect.stringContaining('class="details"'));
  expect(printWindow.document.write).toHaveBeenCalledWith(expect.stringContaining('<th scope="row">PATIENT</th>'));
  expect(printWindow.document.write).toHaveBeenCalledWith(expect.stringContaining('<th scope="row">PATIENT ID</th>'));
  expect(printWindow.document.write).toHaveBeenCalledWith(expect.stringContaining(
    '<th scope="row">DOCTOR ID</th><td>DT-B5173AB8</td>',
  ));
  expect(printWindow.document.write).toHaveBeenCalledWith(expect.stringContaining('<th scope="row">VISIT DATE</th>'));
  expect(printWindow.document.write).toHaveBeenCalledWith(expect.stringMatching(
    /<th scope="row">VISIT DATE<\/th><td>\d{2}\/\d{2}\/\d{4}, \d{2}:\d{2}:\d{2}<\/td>/,
  ));
  expect(printWindow.print).toHaveBeenCalled();
});

test('shows the backend reason when the doctor profile is not linked', async () => {
  apiFetch.mockResolvedValue({
    ok: false,
    status: 409,
    json: async () => ({ message: 'No doctor profile is linked to this account. Contact your hospital administrator.' }),
  });

  render(<DoctorDashboard />);

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'No doctor profile is linked to this account. Contact your hospital administrator.',
  );
});

test('shows only the payslip view within DoctorDashboard and downloads the selected payslip', async () => {
  apiFetch.mockImplementation(async (path) => {
    if (path === '/doctor-portal/dashboard') {
      return { ok: true, json: async () => ({
        doctor: { id: 'doctor-1', doctorName: 'Dr. Example' },
        appointments: [],
        waitingCount: 0,
        followUpCount: 0,
      }) };
    }
    if (path === '/doctor-portal/medications') return { ok: true, json: async () => [] };
    if (path === '/staff/shifts/mine') return { ok: true, json: async () => [] };
    throw new Error(`Unexpected API request: ${path}`);
  });
  payrollApi.downloadMyPayslip.mockResolvedValue({
    blob: new Blob(['%PDF-1.4'], { type: 'application/pdf' }),
    fileName: 'payslip-2026-10.pdf',
  });
  Object.defineProperty(window.URL, 'createObjectURL', {
    configurable: true,
    value: jest.fn(() => 'blob:payslip'),
  });
  Object.defineProperty(window.URL, 'revokeObjectURL', {
    configurable: true,
    value: jest.fn(),
  });
  jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

  render(<DoctorDashboard />);
  expect(await screen.findByText('Dr. Example')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('link', { name: 'Download payslip' }));
  expect(screen.getByRole('heading', { name: 'Download payslip', level: 1 })).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: 'Patient queue' })).not.toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: 'Assigned patients' })).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Back to dashboard' })).toHaveAttribute('href', '#doctor-dashboard');
  fireEvent.change(screen.getByLabelText('Payslip month'), { target: { value: '10' } });
  fireEvent.change(screen.getByLabelText('Payslip year'), { target: { value: '2026' } });
  fireEvent.click(screen.getByRole('button', { name: 'Download payslip' }));

  expect(await screen.findByRole('status')).toHaveTextContent('Payslip for October 2026 downloaded.');
  expect(payrollApi.downloadMyPayslip).toHaveBeenCalledWith('2026-10');
  expect(window.URL.createObjectURL).toHaveBeenCalledWith(expect.any(Blob));
  expect(HTMLAnchorElement.prototype.click).toHaveBeenCalled();
  expect(window.location.pathname).not.toBe('/PayrollPortal');

  fireEvent.click(screen.getByRole('link', { name: 'Back to dashboard' }));
  expect(await screen.findByRole('heading', { name: 'Patient queue' })).toBeInTheDocument();
});

test('shows payroll API errors when no processed payslip is available', async () => {
  apiFetch.mockImplementation(async (path) => {
    if (path === '/doctor-portal/dashboard') {
      return { ok: true, json: async () => ({
        doctor: { id: 'doctor-1', doctorName: 'Dr. Example' },
        appointments: [],
        waitingCount: 0,
        followUpCount: 0,
      }) };
    }
    if (path === '/doctor-portal/medications') return { ok: true, json: async () => [] };
    if (path === '/staff/shifts/mine') return { ok: true, json: async () => [] };
    throw new Error(`Unexpected API request: ${path}`);
  });
  payrollApi.downloadMyPayslip.mockRejectedValue(new Error('A processed payslip is not available for 2026-10'));

  render(<DoctorDashboard />);
  expect(await screen.findByText('Dr. Example')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('link', { name: 'Download payslip' }));
  expect(screen.getByRole('heading', { name: 'Download payslip', level: 1 })).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Payslip month'), { target: { value: '10' } });
  fireEvent.change(screen.getByLabelText('Payslip year'), { target: { value: '2026' } });
  fireEvent.click(screen.getByRole('button', { name: 'Download payslip' }));

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'A processed payslip is not available for 2026-10',
  );
});

test('direct payslip link hides patient information but keeps DoctorDashboard navigation', async () => {
  apiFetch.mockImplementation(async (path) => {
    if (path === '/doctor-portal/dashboard') {
      return { ok: true, json: async () => ({
        doctor: { id: 'doctor-1', doctorName: 'Dr. Example' },
        appointments: [appointment],
        waitingCount: 1,
        followUpCount: 0,
      }) };
    }
    if (path === '/doctor-portal/medications') return { ok: true, json: async () => [] };
    if (path === '/staff/shifts/mine') return { ok: true, json: async () => [] };
    throw new Error(`Unexpected API request: ${path}`);
  });
  window.history.replaceState(null, '', '/DoctorDashboard#doctor-payslips');

  render(<DoctorDashboard />);

  expect(await screen.findByRole('heading', { name: 'Download payslip', level: 1 })).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: 'Patient queue' })).not.toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: 'Assigned patients' })).not.toBeInTheDocument();
  expect(screen.getByLabelText('Payslip month')).toBeInTheDocument();
  expect(apiFetch).toHaveBeenCalledWith('/doctor-portal/dashboard');
  expect(window.location.pathname).toBe('/DoctorDashboard');
  expect(screen.getByRole('link', { name: 'Back to dashboard' })).toBeInTheDocument();
});
