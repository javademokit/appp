import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { apiFetch } from '../API/api';
import PatientPortal from './PatientPortal';
import { downloadAppointmentConfirmation } from './appointmentConfirmation';
import { createMedicalRecordsPdf, downloadMedicalRecordsPdf } from './medicalRecordsPdf';

jest.mock('../API/api', () => ({ apiFetch: jest.fn() }));
jest.mock('react-router-dom', () => ({ Link: 'a' }), { virtual: true });
jest.mock('./appointmentConfirmation', () => ({
  downloadAppointmentConfirmation: jest.fn(),
}));
jest.mock('./medicalRecordsPdf', () => ({
  createMedicalRecordsPdf: jest.fn(),
  downloadMedicalRecordsPdf: jest.fn(),
  HOSPITAL_DETAILS: {
    name: 'MEDCARE HOSPITAL',
    address: 'Whitefield, Bengaluru',
    phone: '18000555422',
    email: 'admin@medora.local',
  },
}));

const originalCreateObjectURL = window.URL.createObjectURL;
const originalRevokeObjectURL = window.URL.revokeObjectURL;

afterEach(() => {
  jest.restoreAllMocks();
  jest.clearAllMocks();
  if (originalCreateObjectURL) {
    Object.defineProperty(window.URL, 'createObjectURL', { configurable: true, value: originalCreateObjectURL });
  } else {
    delete window.URL.createObjectURL;
  }
  if (originalRevokeObjectURL) {
    Object.defineProperty(window.URL, 'revokeObjectURL', { configurable: true, value: originalRevokeObjectURL });
  } else {
    delete window.URL.revokeObjectURL;
  }
});

test('loads the signed-in account patient profile and its linked appointments', async () => {
  apiFetch.mockImplementation(async (path) => {
    const responses = {
      '/patient-portal/profile': { patientId: 'PT-CANONICAL', patientName: 'A Patient', patientAge: '37', gender: 'Female' },
      '/patient-portal/appointments': [{ id: 'booking-1', patientId: 'PT-CANONICAL', date: '2030-01-03', time: '10:00 AM', doctor: 'Dr. Example', appointmentStatus: 'pending' }],
      '/patient-portal/medical-records': { consultations: [], prescriptions: [] },
      '/patient-portal/payments/gateways': { RAZORPAY: false },
      '/doctors': [],
    };
    return { ok: true, json: async () => responses[path] };
  });

  render(<PatientPortal />);

  expect(await screen.findByText('Patient ID: PT-CANONICAL')).toBeInTheDocument();
  expect(screen.queryByRole('option', { name: 'A new patient' })).not.toBeInTheDocument();
  expect(screen.getByText('Dr. Example')).toBeInTheDocument();
  expect(screen.getByText(/Online payment is currently unavailable/)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /pay now|online payment/i })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Download confirmation' })).not.toBeInTheDocument();
  expect(apiFetch).toHaveBeenCalledWith('/patient-portal/profile');
  expect(apiFetch).toHaveBeenCalledWith('/patient-portal/appointments');
});

test('confirmed appointments offer a downloadable confirmation', async () => {
  const appointment = {
    id: 'booking-confirmed',
    patientId: 'PT-CANONICAL',
    date: '2030-01-03',
    time: '10:00 AM',
    doctor: 'Dr. Example',
    reason: 'Checkup',
    appointmentStatus: 'confirmed',
    billingStatus: 'PAID',
    balanceDue: '0.00',
  };
  const profile = { patientId: 'PT-CANONICAL', patientName: 'A Patient' };
  apiFetch.mockImplementation(async (path) => {
    const responses = {
      '/patient-portal/profile': profile,
      '/patient-portal/appointments': [appointment],
      '/patient-portal/medical-records': { consultations: [], prescriptions: [] },
      '/patient-portal/payments/gateways': { RAZORPAY: false },
      '/doctors': [],
    };
    return { ok: true, json: async () => responses[path] };
  });

  render(<PatientPortal />);

  fireEvent.click(await screen.findByRole('button', { name: 'Download confirmation' }));

  expect(downloadAppointmentConfirmation).toHaveBeenCalledWith(appointment, profile);
  expect(screen.getByText('Confirmed')).toBeInTheDocument();
});

test('books through the selected doctor profile ID', async () => {
  apiFetch.mockImplementation(async (path, options = {}) => {
    if (path === '/patient-portal/appointments' && options.method === 'POST') {
      return { ok: true, json: async () => ({ date: '2030-01-03', time: '10:00 AM' }) };
    }
    if (path === '/patient-portal/profile') {
      return { ok: true, json: async () => ({ patientId: 'PT-CANONICAL', patientName: 'A Patient' }) };
    }
    if (path === '/patient-portal/appointments') {
      return { ok: true, json: async () => [] };
    }
    if (path === '/patient-portal/medical-records') {
      return { ok: true, json: async () => ({ consultations: [], prescriptions: [] }) };
    }
    if (path === '/patient-portal/payments/gateways') {
      return { ok: true, json: async () => ({ RAZORPAY: false }) };
    }
    if (path === '/doctors') {
      return { ok: true, json: async () => [{
        id: 'doctor-profile-1',
        doctorName: 'Dr. Example',
        doctorSpecialistName: 'Cardiology',
        doctorDestination: 'Cardiology Department',
        doctorAvailabletime: ['10:00 AM'],
      }] };
    }
    if (path.startsWith('/patient-portal/availability?')) {
      return { ok: true, json: async () => ['10:00 AM'] };
    }
    return { ok: false, json: async () => ({ message: 'Unexpected request' }) };
  });

  render(<PatientPortal />);
  await screen.findByRole('option', { name: /Dr. Example/ });
  fireEvent.change(await screen.findByLabelText('Doctor'), { target: { value: 'doctor-profile-1' } });
  expect(await screen.findByText('Department / ward: Cardiology Department')).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2030-01-03' } });
  await screen.findByRole('option', { name: '10:00 AM' });
  fireEvent.change(screen.getByLabelText('Available time'), { target: { value: '10:00 AM' } });
  fireEvent.click(screen.getByRole('button', { name: 'Book appointment' }));

  await waitFor(() => expect(apiFetch.mock.calls.some(([path, options]) => (
    path === '/patient-portal/appointments' && options?.method === 'POST'
  ))).toBe(true));
  const [, request] = apiFetch.mock.calls.find(([path, options]) => (
    path === '/patient-portal/appointments' && options?.method === 'POST'
  ));
  expect(JSON.parse(request.body)).toMatchObject({
    doctorId: 'doctor-profile-1',
    doctor: 'Dr. Example',
    date: '2030-01-03',
    time: '10:00 AM',
  });
  expect(apiFetch).toHaveBeenCalledWith(
    '/patient-portal/availability?doctorId=doctor-profile-1&date=2030-01-03',
  );
});

test('shows actionable booking error details returned by the API', async () => {
  apiFetch.mockImplementation(async (path, options = {}) => {
    if (path === '/patient-portal/appointments' && options.method === 'POST') {
      return { ok: false, status: 409, json: async () => ({ detail: 'Selected time is not available for this doctor' }) };
    }
    if (path === '/patient-portal/profile') {
      return { ok: true, json: async () => ({ patientId: 'PT-CANONICAL', patientName: 'A Patient' }) };
    }
    if (path === '/patient-portal/appointments') return { ok: true, json: async () => [] };
    if (path === '/patient-portal/medical-records') {
      return { ok: true, json: async () => ({ consultations: [], prescriptions: [] }) };
    }
    if (path === '/patient-portal/payments/gateways') {
      return { ok: true, json: async () => ({ RAZORPAY: false }) };
    }
    if (path === '/doctors') return { ok: true, json: async () => [{
      id: 'doctor-profile-1',
      doctorName: 'Dr. Example',
      doctorSpecialistName: 'Cardiology',
      doctorAvailabletime: ['10:00 AM'],
    }] };
    if (path.startsWith('/patient-portal/availability?')) {
      return { ok: true, json: async () => ['10:00 AM'] };
    }
    return { ok: false, status: 404, json: async () => ({ message: 'Unexpected request' }) };
  });

  render(<PatientPortal />);
  await screen.findByRole('option', { name: /Dr. Example/ });
  fireEvent.change(screen.getByLabelText('Doctor'), { target: { value: 'doctor-profile-1' } });
  fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2030-01-03' } });
  await screen.findByRole('option', { name: '10:00 AM' });
  fireEvent.change(screen.getByLabelText('Available time'), { target: { value: '10:00 AM' } });
  fireEvent.click(screen.getByRole('button', { name: 'Book appointment' }));

  expect(await screen.findByRole('alert')).toHaveTextContent('Selected time is not available for this doctor');
});

test('shows prescription visits and opens or downloads their medical record PDF', async () => {
  const profile = { patientId: 'PT-CANONICAL', patientName: 'A Patient' };
  const createObjectURL = jest.fn().mockReturnValue('blob:patient-record');
  const revokeObjectURL = jest.fn();
  Object.defineProperty(window.URL, 'createObjectURL', { configurable: true, value: createObjectURL });
  Object.defineProperty(window.URL, 'revokeObjectURL', { configurable: true, value: revokeObjectURL });
  const previewWindow = { addEventListener: jest.fn() };
  const openWindow = jest.spyOn(window, 'open').mockReturnValue(previewWindow);
  createMedicalRecordsPdf.mockReturnValue(new Blob(['%PDF-1.4'], { type: 'application/pdf' }));
  const consultation = {
    id: 'consultation-1',
    appointmentId: 'booking-1',
    doctorName: 'Dr. Example',
    symptoms: 'Recurring headache',
    bloodPressure: '120/80 mmHg',
    diagnosis: 'Tension headache',
    prescription: 'Rest and hydration',
    labOrders: ['CBC'],
    doctorNotes: 'Review if symptoms persist',
    followUpDate: '2030-01-10',
    createdAt: '2030-01-03T10:00:00Z',
  };
  const prescription = {
    id: 'rx-1',
    consultationId: consultation.id,
    appointmentId: consultation.appointmentId,
    status: 'PENDING',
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
      instructions: 'Take after meals',
    }],
  };
  apiFetch.mockImplementation(async (path) => {
    const responses = {
      '/patient-portal/profile': profile,
      '/patient-portal/appointments': [],
      '/patient-portal/medical-records': { consultations: [consultation], prescriptions: [prescription] },
      '/patient-portal/payments/gateways': { RAZORPAY: false },
      '/doctors': [],
    };
    return { ok: true, json: async () => responses[path] };
  });

  render(<PatientPortal />);

  expect(await screen.findByRole('heading', { name: 'My prescriptions' })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Tests to get done' })).toBeInTheDocument();
  expect(screen.getByText('Tension headache')).toBeInTheDocument();
  expect(screen.getByText((_, element) => element.tagName === 'SPAN'
    && element.textContent.includes('1 medicines, 1 tests'))).toBeInTheDocument();
  expect(screen.getAllByText('CBC')).toHaveLength(1);
  expect(screen.queryByRole('button', { name: 'Complete consultation' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'View and print' }));

  expect(screen.getByRole('dialog', { name: 'Patient prescription' })).toBeInTheDocument();
  expect(screen.getByText('Recurring headache')).toBeInTheDocument();
  expect(screen.getByText((_, element) => element.tagName === 'TD'
    && element.textContent.includes('Amoxicillin'))).toBeInTheDocument();
  expect(screen.getAllByText('CBC')).toHaveLength(2);
  fireEvent.click(screen.getByRole('button', { name: 'Print prescription' }));
  expect(createMedicalRecordsPdf).toHaveBeenCalledWith({
    consultations: [consultation],
    prescriptions: [prescription],
  }, profile);
  expect(createObjectURL).toHaveBeenCalledWith(expect.objectContaining({ type: 'application/pdf' }));
  expect(openWindow).toHaveBeenCalledWith('blob:patient-record', '_blank');
  expect(screen.getByText('Your medical record PDF opened in a new tab. Use the PDF viewer to print it.')).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Download PDF' }));

  expect(downloadMedicalRecordsPdf).toHaveBeenCalledWith({
    consultations: [consultation],
    prescriptions: [prescription],
  }, profile);
  expect(screen.getByText('Consultation record PDF was downloaded.')).toBeInTheDocument();
});
