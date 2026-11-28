import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { apiFetch } from '../API/api';
import { api as payrollApi } from '../payrollDesk/payrollApi';
import UserAccessPage from './UserAccessPage';

jest.mock('../API/api', () => ({ apiFetch: jest.fn() }));
jest.mock('../payrollDesk/payrollApi', () => ({ api: { employees: jest.fn() } }));

beforeEach(() => payrollApi.employees.mockResolvedValue([]));

afterEach(() => jest.clearAllMocks());

test('hospital administrator can assign a staff role to another registered account', async () => {
  const accounts = [
    { id: 'account-admin', userId: 'admin-one', emailId: 'admin@example.test', roles: ['HOSPITAL_ADMIN'], active: true },
    { id: 'account-patient', userId: 'staff-one', emailId: 'staff@example.test', roles: ['PATIENT'], active: true },
  ];
  apiFetch.mockImplementation(async (path, options = {}) => {
    if (path === '/users/staff-one/roles' && options.method === 'PUT') {
      const assigned = JSON.parse(options.body).roles;
      return { ok: true, json: async () => ({ userId: 'staff-one', roles: assigned }) };
    }
    if (path === '/users/me') {
      return { ok: true, json: async () => ({ username: 'admin-one', roles: ['HOSPITAL_ADMIN'] }) };
    }
    if (path === '/doctors') return { ok: true, json: async () => [] };
    if (path === '/nursing/nurses') return { ok: true, json: async () => [] };
    if (path === '/users') return { ok: true, json: async () => accounts };
    return { ok: false, json: async () => ({ message: 'Unexpected request' }) };
  });

  render(<UserAccessPage />);

  const staffRow = (await screen.findByText('staff-one')).closest('tr');
  fireEvent.click(within(staffRow).getByRole('checkbox', { name: 'DOCTOR' }));
  fireEvent.click(staffRow.querySelector('button'));

  await waitFor(() => expect(apiFetch).toHaveBeenCalledWith('/users/staff-one/roles', {
    method: 'PUT',
    body: JSON.stringify({ roles: ['PATIENT', 'DOCTOR'] }),
  }));
  expect(await screen.findByText(/Access roles updated for staff-one/)).toBeInTheDocument();
});

test('hospital administrator can create a CRM staff account directly', async () => {
  const accounts = [
    { id: 'account-admin', userId: 'admin-one', emailId: 'admin@example.test', roles: ['HOSPITAL_ADMIN'], active: true },
  ];
  apiFetch.mockImplementation(async (path, options = {}) => {
    if (path === '/users/staff' && options.method === 'POST') {
      const createdAccount = {
        id: 'account-crm',
        ...JSON.parse(options.body),
        active: true,
      };
      accounts.push(createdAccount);
      return {
        ok: true,
        json: async () => ({ userId: createdAccount.userId }),
      };
    }
    if (path === '/users/me') {
      return { ok: true, json: async () => ({ username: 'admin-one', roles: ['HOSPITAL_ADMIN'] }) };
    }
    if (path === '/doctors') return { ok: true, json: async () => [] };
    if (path === '/nursing/nurses') return { ok: true, json: async () => [] };
    if (path === '/users') return { ok: true, json: async () => accounts };
    return { ok: false, json: async () => ({ message: 'Unexpected request' }) };
  });

  render(<UserAccessPage />);
  fireEvent.change(await screen.findByLabelText('User ID'), { target: { value: 'crm-one' } });
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'crm@example.test' } });
  fireEvent.change(screen.getByLabelText('Mobile number'), { target: { value: '5551234567' } });
  fireEvent.change(screen.getByLabelText('Temporary password'), { target: { value: 'StrongStaffPass2026' } });
  fireEvent.click(screen.getByRole('button', { name: 'Create staff account' }));

  await waitFor(() => expect(apiFetch).toHaveBeenCalledWith('/users/staff', expect.objectContaining({
    method: 'POST',
    body: JSON.stringify({
      userId: 'crm-one',
      emailId: 'crm@example.test',
      mobileNo: '5551234567',
      password: 'StrongStaffPass2026',
      roles: ['CRM_EXECUTIVE'],
    }),
  })));
  expect(await screen.findByText(/Staff account crm-one created/)).toBeInTheDocument();
  expect(await screen.findByText('crm-one')).toBeInTheDocument();
});

test('administrator can manually create a patient login and patient profile', async () => {
  apiFetch.mockImplementation(async (path, options = {}) => {
    if (path === '/users/patients' && options.method === 'POST') {
      return { ok: true, json: async () => ({ userId: 'patient-one' }) };
    }
    if (path === '/users/me') {
      return { ok: true, json: async () => ({ username: 'admin-one', roles: ['HOSPITAL_ADMIN'] }) };
    }
    if (path === '/doctors') return { ok: true, json: async () => [] };
    if (path === '/nursing/nurses') return { ok: true, json: async () => [] };
    if (path === '/users') return { ok: true, json: async () => [] };
    return { ok: false, json: async () => ({ message: 'Unexpected request' }) };
  });

  render(<UserAccessPage />);
  fireEvent.change(await screen.findByLabelText('Account type'), { target: { value: 'patient' } });
  fireEvent.change(screen.getByLabelText('User ID'), { target: { value: 'patient-one' } });
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'patient@example.test' } });
  fireEvent.change(screen.getByLabelText('Mobile number'), { target: { value: '5557654321' } });
  fireEvent.change(screen.getByLabelText('Temporary password'), { target: { value: 'StrongPatientPass2026' } });
  fireEvent.change(screen.getByLabelText('Patient full name'), { target: { value: 'Pat Example' } });
  fireEvent.change(screen.getByLabelText('Age'), { target: { value: '42' } });
  fireEvent.change(screen.getByLabelText('Gender'), { target: { value: 'Female' } });
  fireEvent.change(screen.getByLabelText('Address'), { target: { value: '12 Example Street' } });
  fireEvent.click(screen.getByRole('button', { name: 'Create patient account' }));

  await waitFor(() => expect(apiFetch).toHaveBeenCalledWith('/users/patients', {
    method: 'POST',
    body: JSON.stringify({
      userId: 'patient-one',
      emailId: 'patient@example.test',
      mobileNo: '5557654321',
      password: 'StrongPatientPass2026',
      patientName: 'Pat Example',
      patientAge: '42',
      gender: 'Female',
      patientAddress: '12 Example Street',
    }),
  }));
  expect(await screen.findByText(/Patient account patient-one created/)).toBeInTheDocument();
});

test('administrator cannot create a doctor login without a Payroll Desk employee link', async () => {
  apiFetch.mockImplementation(async (path) => {
    if (path === '/users/me') {
      return { ok: true, json: async () => ({ username: 'admin-one', roles: ['HOSPITAL_ADMIN'] }) };
    }
    if (path === '/nursing/nurses') return { ok: true, json: async () => [] };
    if (path === '/users') return { ok: true, json: async () => [] };
    return { ok: false, json: async () => ({ message: 'Unexpected request' }) };
  });

  render(<UserAccessPage />);
  fireEvent.change(await screen.findByLabelText('User ID'), { target: { value: 'doctor-one' } });
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'doctor@example.test' } });
  fireEvent.change(screen.getByLabelText('Temporary password'), { target: { value: 'StrongDoctorPass2026' } });
  fireEvent.click(screen.getByRole('checkbox', { name: 'DOCTOR' }));
  fireEvent.submit(screen.getByRole('button', { name: 'Create staff account' }).closest('form'));

  expect(await screen.findByRole('alert')).toHaveTextContent('Select a doctor employee from Payroll Desk.');
  expect(apiFetch).not.toHaveBeenCalledWith('/users/staff', expect.anything());
});

test('administrator links a new doctor account to the selected Payroll Desk employee ID', async () => {
  const employees = [{
    id: 11,
    code: 'DT-000042',
    name: 'Dr. Example',
    department: 'Cardiology',
    role: 'Doctor',
    phone: '5551234567',
  }];
  payrollApi.employees.mockResolvedValue(employees);
  apiFetch.mockImplementation(async (path, options = {}) => {
    if (path === '/users/staff' && options.method === 'POST') {
      return { ok: true, json: async () => ({ userId: 'doctor-account' }) };
    }
    if (path === '/users/me') {
      return { ok: true, json: async () => ({ username: 'admin-one', roles: ['HOSPITAL_ADMIN'] }) };
    }
    if (path === '/doctors') return { ok: true, json: async () => [] };
    if (path === '/nursing/nurses') return { ok: true, json: async () => [] };
    if (path === '/users') return { ok: true, json: async () => [] };
    return { ok: false, json: async () => ({ message: 'Unexpected request' }) };
  });

  render(<UserAccessPage />);
  fireEvent.change(await screen.findByLabelText('User ID'), { target: { value: 'doctor-account' } });
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'dt@example.test' } });
  fireEvent.change(screen.getByLabelText('Temporary password'), { target: { value: 'StrongDoctorPass2026' } });
  fireEvent.click(screen.getByRole('checkbox', { name: 'DOCTOR' }));
  fireEvent.change(await screen.findByLabelText('Payroll doctor employee'), { target: { value: 'DT-000042' } });
  fireEvent.click(screen.getByRole('button', { name: 'Create staff account' }));

  await waitFor(() => expect(apiFetch).toHaveBeenCalledWith('/users/staff', {
    method: 'POST',
    body: JSON.stringify({
      userId: 'doctor-account',
      emailId: 'dt@example.test',
      mobileNo: '',
      password: 'StrongDoctorPass2026',
      roles: ['CRM_EXECUTIVE', 'DOCTOR'],
      payrollEmployeeCode: 'DT-000042',
    }),
  }));
  expect(await screen.findByText(/Staff account doctor-account created/)).toBeInTheDocument();
});

test('administrator links an existing doctor login to a Payroll Desk employee', async () => {
  const payrollEmployee = {
    id: 11,
    code: 'DT-000042',
    name: 'Dr. Example',
    department: 'Cardiology',
    role: 'Doctor',
  };
  payrollApi.employees.mockResolvedValue([payrollEmployee]);
  apiFetch.mockImplementation(async (path, options = {}) => {
    if (path === '/users/shyam/doctor-profile' && options.method === 'PUT') {
      return { ok: true, json: async () => ({ doctorId: 'doctor-profile-1', payrollEmployeeCode: 'DT-000042' }) };
    }
    if (path === '/users/me') {
      return { ok: true, json: async () => ({ username: 'admin-one', roles: ['HOSPITAL_ADMIN'] }) };
    }
    if (path === '/nursing/nurses') return { ok: true, json: async () => [] };
    if (path === '/users') {
      return { ok: true, json: async () => [{
        id: 'account-1',
        userId: 'shyam',
        emailId: 'dt@example.test',
        roles: ['DOCTOR'],
        doctorId: null,
        payrollEmployeeCode: null,
        active: true,
      }] };
    }
    return { ok: false, json: async () => ({ message: 'Unexpected request' }) };
  });

  render(<UserAccessPage />);
  fireEvent.change(await screen.findByLabelText('Payroll doctor employee for shyam'), {
    target: { value: 'DT-000042' },
  });

  await waitFor(() => expect(apiFetch).toHaveBeenCalledWith('/users/shyam/doctor-profile', {
    method: 'PUT',
    body: JSON.stringify({ payrollEmployeeCode: 'DT-000042' }),
  }));
  expect(await screen.findByText('Payroll doctor employee linked to shyam.')).toBeInTheDocument();
});

test('shows Payroll Desk validation details when a doctor employee cannot be verified', async () => {
  payrollApi.employees.mockResolvedValue([{
    id: 11,
    code: 'DT-000042',
    name: 'Dr. Example',
    role: 'Doctor',
  }]);
  apiFetch.mockImplementation(async (path, options = {}) => {
    if (path === '/users/staff' && options.method === 'POST') {
      return {
        ok: false,
        status: 400,
        text: async () => JSON.stringify({
          message: 'The selected payroll employee ID was not found',
        }),
      };
    }
    if (path === '/users/me') {
      return { ok: true, text: async () => JSON.stringify({ username: 'admin-one', roles: ['HOSPITAL_ADMIN'] }) };
    }
    if (path === '/nursing/nurses') return { ok: true, text: async () => '[]' };
    if (path === '/users') return { ok: true, text: async () => '[]' };
    return { ok: false, status: 404, text: async () => '{}' };
  });

  render(<UserAccessPage />);
  fireEvent.change(await screen.findByLabelText('User ID'), { target: { value: 'doctor-one' } });
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'doctor@example.test' } });
  fireEvent.change(screen.getByLabelText('Temporary password'), { target: { value: 'StrongDoctorPass2026' } });
  fireEvent.click(screen.getByRole('checkbox', { name: 'DOCTOR' }));
  fireEvent.change(await screen.findByLabelText('Payroll doctor employee'), { target: { value: 'DT-000042' } });
  fireEvent.click(screen.getByRole('button', { name: 'Create staff account' }));

  expect(await screen.findByRole('alert')).toHaveTextContent('The selected payroll employee ID was not found');
  expect(screen.queryByText('Request failed')).not.toBeInTheDocument();
});
