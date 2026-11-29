import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { apiFetch } from '../API/api';
import { api as payrollApi } from '../payrollDesk/payrollApi';
import PayrollPage from '../pages/payroll/PayrollRun';

jest.mock('../API/api', () => ({ apiFetch: jest.fn() }));
jest.mock('../payrollDesk/payrollApi', () => ({ api: {
  myOvertimeRequests: jest.fn(),
  overtimeRequests: jest.fn(),
  requestOvertime: jest.fn(),
  approveOvertimeRequest: jest.fn(),
  rejectOvertimeRequest: jest.fn(),
  markOvertimePaid: jest.fn(),
  myOvertimeAllowance: jest.fn(),
  overtimeSettings: jest.fn(),
  overtimeRoles: jest.fn(),
  saveOvertimeSetting: jest.fn(),
  myOvertimeBankDetails: jest.fn(),
  saveMyOvertimeBankDetails: jest.fn(),
  overtimePayoutDetails: jest.fn(),
} }));

const jsonResponse = (body) => ({
  ok: true,
  status: 200,
  headers: { get: () => 'application/json' },
  json: async () => body,
});

describe('PayrollPage', () => {
  afterEach(() => {
    jest.clearAllMocks();
    window.history.pushState({}, '', '/');
  });

  beforeEach(() => {
    payrollApi.myOvertimeRequests.mockResolvedValue([]);
    payrollApi.overtimeRequests.mockResolvedValue([]);
    payrollApi.requestOvertime.mockResolvedValue({});
    payrollApi.approveOvertimeRequest.mockResolvedValue({});
    payrollApi.rejectOvertimeRequest.mockResolvedValue({});
    payrollApi.markOvertimePaid.mockResolvedValue({});
    payrollApi.myOvertimeAllowance.mockResolvedValue({
      employeeRole: 'Nurse', dailyAllowance: 10000, configured: true,
    });
    payrollApi.overtimeSettings.mockResolvedValue([]);
    payrollApi.overtimeRoles.mockResolvedValue(['Doctor', 'Nurse']);
    payrollApi.saveOvertimeSetting.mockResolvedValue({});
    payrollApi.myOvertimeBankDetails.mockResolvedValue({
      bank: 'Example Bank', bankAccountNumber: '123456789012', ifscCode: 'HDFC0001234', configured: true,
    });
    payrollApi.saveMyOvertimeBankDetails.mockResolvedValue({
      bank: 'Example Bank', bankAccountNumber: '123456789012', ifscCode: 'HDFC0001234', configured: true,
    });
    payrollApi.overtimePayoutDetails.mockResolvedValue({
      bank: 'Example Bank', bankAccountNumber: '123456789012', ifscCode: 'HDFC0001234', configured: true,
    });
  });

  it('shows the generic HR dashboard and employee onboarding UI', async () => {
    apiFetch.mockImplementation(async (path, options = {}) => {
      const responses = {
        '/users/me': { username: 'hr-user', roles: ['HR'] },
        '/hr/dashboard': {
          totalEmployees: 245, activeEmployees: 230, onLeave: 10, noticePeriod: 3,
          payrollSummary: { month: '2026-10', status: 'PENDING_APPROVAL', totalGross: 18540000, totalDeduction: 2850000, totalNet: 15690000 },
          attendanceToday: { present: 218, absent: 12, onLeave: 10 },
          pendingActions: { onboarding: 8, leaveApprovals: 5, payrollApprovals: 1, documents: 3 },
        },
        '/employees': [{
          id: 'employee-1', employeeCode: 'EMP-10025', firstName: 'Rahul', lastName: 'Sharma',
          employeeType: 'DOCTOR', departmentName: 'Cardiology', designationName: 'Senior Doctor',
          joiningDate: '2026-10-01', status: 'ACTIVE',
        }],
        '/departments': [],
        '/designations': [],
        '/shifts': [],
        '/employee-types': [
          { id: 'type-doctor', code: 'DOCTOR', name: 'Doctor', status: 'ACTIVE' },
          { id: 'type-other', code: 'OTHER', name: 'Other', status: 'ACTIVE' },
        ],
        '/doctors': [{
          id: 'doctor-profile-1', doctorName: 'Dr. Example', doctorSpecialistName: 'Cardiology',
          doctorDestination: 'Cardiology Department',
        }],
      };
      if (path === '/employees' && options.method === 'POST') return jsonResponse({ id: 'employee-1' });
      const body = Object.entries(responses).find(([key]) => path.startsWith(key))?.[1] || [];
      return jsonResponse(body);
    });

    render(<PayrollPage />);

    expect(await screen.findByText('245')).toBeInTheDocument();
    expect(screen.getByText('Total employees')).toBeInTheDocument();
    expect(screen.getByText('Net payroll')).toBeInTheDocument();
    expect(screen.getByText('Attendance today')).toBeInTheDocument();
    expect(screen.getByText('Pending actions')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Doctors' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Employees' }));
    expect(await screen.findByText('Rahul Sharma')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add employee', exact: true }));
    expect(screen.getByRole('dialog', { name: 'Add employee' })).toBeInTheDocument();
    expect(screen.getByLabelText(/First name/)).toBeRequired();
    expect(screen.getByLabelText(/Employee type/)).toBeInTheDocument();
    expect(screen.getByLabelText('PAN card')).not.toBeRequired();
    expect(screen.getByLabelText('Aadhaar card')).not.toBeRequired();
    expect(screen.getByLabelText('Experience letter')).not.toBeRequired();
  });

  it('shows salary components and salary structures one at a time', async () => {
    apiFetch.mockImplementation(async (path) => {
      const responses = {
        '/users/me': { username: 'hr-user', roles: ['HR'] },
        '/hr/dashboard': {},
        '/salary/components': [],
        '/salary/structures': [],
        '/employees': [],
      };
      return jsonResponse(responses[path] || []);
    });

    render(<PayrollPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Salary' }));

    expect(await screen.findByText('No components configured')).toBeInTheDocument();
    expect(screen.queryByText(/Assign each employee their own effective-dated/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Salary Structures' }));
    expect(await screen.findByText(/Assign each employee their own effective-dated/)).toBeInTheDocument();
    expect(screen.queryByText('No components configured')).not.toBeInTheDocument();
  });

  it('limits the embedded admin workspace to payroll only', async () => {
    apiFetch.mockImplementation(async (path) => {
      if (path === '/users/me') return jsonResponse({ username: 'admin', roles: ['HOSPITAL_ADMIN'] });
      if (path.startsWith('/payroll?month=')) return jsonResponse([]);
      return jsonResponse([]);
    });

    render(<PayrollPage hideHeader payrollOnly />);

    expect(await screen.findByRole('heading', { name: /Run Payroll/ })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Payroll views' }))
      .toHaveTextContent('Payroll run');
    expect(screen.queryByRole('navigation', { name: 'HR workspace' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Employees' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Salary' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Attendance' })).not.toBeInTheDocument();
  });

  it('keeps embedded payroll run, approval, history, and overtime views available', async () => {
    apiFetch.mockImplementation(async (path) => {
      if (path === '/users/me') return jsonResponse({ username: 'admin', roles: ['HOSPITAL_ADMIN'] });
      if (path === '/payroll') return jsonResponse([{
        id: 'history-run', month: '2026-10', status: 'PAID',
        employeeCount: 1, totalGross: 1000, totalDeduction: 100, totalNet: 900,
      }]);
      if (path.startsWith('/payroll?month=')) return jsonResponse([{
        id: 'approval-run', month: '2026-10', status: 'PENDING_APPROVAL',
        employeeCount: 1, totalGross: 1000, totalDeduction: 100, totalNet: 900,
      }]);
      return jsonResponse([]);
    });

    render(<PayrollPage hideHeader payrollOnly />);

    const tabs = await screen.findByRole('navigation', { name: 'Payroll views' });
    expect(tabs).toHaveTextContent('Payroll run');
    expect(tabs).toHaveTextContent('Payroll approval');
    expect(tabs).toHaveTextContent('Payroll history');
    expect(tabs).toHaveTextContent('Overtime allowances');

    fireEvent.click(screen.getByRole('button', { name: 'Payroll history' }));
    expect(await screen.findByRole('heading', { name: 'Payroll History' })).toBeInTheDocument();
    expect(screen.getByText('Paid')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Payroll approval' }));
    expect(await screen.findByRole('heading', { name: 'Payroll Approval' })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Payroll views' })).toBeInTheDocument();
  });

  it('lets payroll managers access generated employee payslips inside the admin payroll workspace', async () => {
    apiFetch.mockImplementation(async (path) => {
      if (path === '/users/me') return jsonResponse({ username: 'admin', roles: ['HOSPITAL_ADMIN'] });
      if (path.startsWith('/payroll?month=')) {
        return jsonResponse([{ id: 'paid-run', month: '2026-10', status: 'PAID', employeeCount: 1 }]);
      }
      if (path.startsWith('/payslips?month=')) {
        return jsonResponse([{
          id: 'slip-1', payslipNumber: 'PS-2026-10-1', month: '2026-10', netSalary: 57800,
          employeeName: 'Anita Singh', employeeCode: 'EMP-10026',
        }]);
      }
      return jsonResponse([]);
    });

    render(<PayrollPage hideHeader payrollOnly />);

    expect(await screen.findByRole('heading', { name: /Run Payroll/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Payslips' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Payslips' }));

    expect(await screen.findByRole('heading', { name: 'Generated payslips' })).toBeInTheDocument();
    expect(await screen.findByText('PS-2026-10-1')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Download PS-2026-10-1' })).toBeInTheDocument();
    await waitFor(() => expect(apiFetch.mock.calls.some(([path]) => path.startsWith('/payslips?month='))).toBe(true));
    expect(screen.queryByRole('button', { name: 'Employees' })).not.toBeInTheDocument();
  });

  it('offers the existing payroll run instead of a non-working create action', async () => {
    const month = new Date().toISOString().slice(0, 7);
    apiFetch.mockImplementation(async (path) => {
      if (path === '/users/me') return jsonResponse({ username: 'admin', roles: ['HOSPITAL_ADMIN'] });
      if (path.startsWith('/payroll?month=')) {
        return jsonResponse([{
          id: 'existing-run', month, status: 'DRAFT', employeeCount: 0,
          totalGross: 0, totalDeduction: 0, totalNet: 0,
        }]);
      }
      return jsonResponse([]);
    });

    render(<PayrollPage hideHeader payrollOnly />);

    const continueButtons = await screen.findAllByRole('button', { name: 'Continue current run' });
    fireEvent.click(continueButtons[0]);

    expect(await screen.findByRole('heading', { name: 'Review payroll' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Calculate payroll' })).toBeInTheDocument();
  });

  it('allows an admin to request and approve its own payroll run', async () => {
    const month = new Date().toISOString().slice(0, 7);
    let status = 'CALCULATED';
    apiFetch.mockImplementation(async (path, options = {}) => {
      if (path === '/users/me') {
        return jsonResponse({
          username: 'admin', emailId: 'admin@medcare.local', roles: ['HOSPITAL_ADMIN'],
        });
      }
      if (path.startsWith('/payroll?month=')) {
        return jsonResponse([{
          id: 'calculated-run', month, status, createdBy: 'admin@medcare.local',
          employeeCount: 1, totalGross: 1000, totalDeduction: 100, totalNet: 900, items: [],
        }]);
      }
      if (path === '/payroll/calculated-run/request-approval' && options.method === 'POST') {
        status = 'PENDING_APPROVAL';
        return jsonResponse({ id: 'calculated-run', status });
      }
      if (path === '/payroll/calculated-run/approve' && options.method === 'POST') {
        status = 'APPROVED';
        return jsonResponse({ id: 'calculated-run', status });
      }
      return jsonResponse([]);
    });

    render(<PayrollPage hideHeader payrollOnly />);

    const requestButton = await screen.findByRole('button', { name: 'Request approval' });
    expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reject' })).toBeInTheDocument();
    fireEvent.click(requestButton);

    expect(await screen.findByRole('status')).toHaveTextContent('Payroll request-approval completed.');
    expect(await screen.findByRole('button', { name: 'Approve' })).toBeInTheDocument();
    expect(screen.queryByText('Awaiting another approver')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Payroll approve completed.');
    expect(await screen.findByRole('button', { name: 'Generate payslips' })).toBeInTheDocument();
  });

  it('keeps employee onboarding available in its separate embedded workspace', async () => {
    apiFetch.mockImplementation(async (path) => {
      const responses = {
        '/users/me': { username: 'admin', roles: ['HOSPITAL_ADMIN'] },
        '/employees': [],
        '/departments': [],
        '/designations': [],
        '/shifts': [],
        '/employee-types': [],
        '/doctors': [],
      };
      return jsonResponse(responses[path] || []);
    });

    render(<PayrollPage hideHeader employeesOnly />);

    expect(await screen.findByRole('heading', { name: 'Employees' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add employee', exact: true }));
    expect(screen.getByRole('dialog', { name: 'Add employee' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Payroll' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Salary' })).not.toBeInTheDocument();
  });

  it('keeps both existing salary component and structure screens available in the salary workspace', async () => {
    apiFetch.mockImplementation(async (path) => {
      const responses = {
        '/users/me': { username: 'admin', roles: ['HOSPITAL_ADMIN'] },
        '/salary/components': [{ id: 'basic', code: 'BASIC', name: 'Basic', type: 'EARNING', value: 18000 }],
        '/salary/structures': [{
          id: 'structure-1', employeeName: 'Riya Shah', employeeCode: 'EMP-1',
          components: [{ componentId: 'basic', amount: 25000, units: 1 }],
        }],
        '/employees': [],
      };
      return jsonResponse(responses[path] || []);
    });

    render(<PayrollPage hideHeader salaryOnly />);

    expect(await screen.findByRole('heading', { name: 'Salary' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Salary Components' }));
    expect(await screen.findByText('Basic')).toBeInTheDocument();
    expect(screen.queryByText('Riya Shah')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Salary Structures' }));
    expect(await screen.findByText('Riya Shah')).toBeInTheDocument();
    expect(screen.getByText('₹25,000')).toBeInTheDocument();
    expect(screen.queryByText('Basic')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add component' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Assign structure' })).toBeInTheDocument();
  });

  it('routes PayrollPortal salary setup links to the AdminDashboard workspace', async () => {
    apiFetch.mockImplementation(async (path) => {
      if (path === '/users/me') return jsonResponse({ username: 'admin', roles: ['HOSPITAL_ADMIN'] });
      return jsonResponse([]);
    });

    render(<PayrollPage />);

    expect(await screen.findByRole('link', { name: 'Salary' }))
      .toHaveAttribute('href', '/AdminDashboard?section=salary');
    expect(screen.getByRole('link', { name: 'Salary Components' }))
      .toHaveAttribute('href', '/AdminDashboard?section=salary');
    expect(screen.getByRole('link', { name: 'Salary Structures' }))
      .toHaveAttribute('href', '/AdminDashboard?section=salary&salaryView=structures');
    expect(screen.queryByRole('link', { name: 'Payslips' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Payslips' })).not.toBeInTheDocument();
  });

  it('shows doctor profiles for doctor employees and keeps Other selectable', async () => {
    apiFetch.mockImplementation(async (path, options = {}) => {
      const responses = {
        '/users/me': { username: 'hr-user', roles: ['HR'] },
        '/employees': [],
        '/departments': [{ id: 'department-cardio', name: 'Cardiology Department', code: 'CARDIOLOGY' }],
        '/designations': [],
        '/shifts': [],
        '/employee-types': [
          { id: 'type-doctor', code: 'DOCTOR', name: 'Doctor', status: 'ACTIVE' },
          { id: 'type-other', code: 'OTHER', name: 'Other', status: 'ACTIVE' },
        ],
        '/doctors': [{
          id: 'doctor-profile-1', doctorName: 'Dr. Example', doctorSpecialistName: 'Cardiology',
          doctorDestination: 'Cardiology Department',
        }],
      };
      if (path === '/employees' && options.method === 'POST') return jsonResponse({ id: 'employee-1' });
      const body = Object.entries(responses).find(([key]) => path.startsWith(key))?.[1] || [];
      return jsonResponse(body);
    });

    render(<PayrollPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Employees' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Add employee', exact: true }));
    const employeeType = screen.getByLabelText(/Employee type/);
    expect(screen.getByRole('option', { name: 'Other' })).toBeInTheDocument();
    fireEvent.change(employeeType, { target: { value: 'OTHER' } });
    expect(employeeType).toHaveValue('OTHER');
    fireEvent.change(employeeType, { target: { value: 'DOCTOR' } });

    const doctorProfile = screen.getByLabelText('Doctor profile');
    expect(doctorProfile).toHaveDisplayValue('No doctor profile linked');
    expect(screen.getByRole('option', { name: 'Dr. Example · Cardiology · Cardiology Department' }))
      .toBeInTheDocument();
    fireEvent.change(doctorProfile, { target: { value: 'doctor-profile-1' } });
    expect(screen.getByLabelText(/^Department/)).toHaveValue('department-cardio');

    fireEvent.change(screen.getByLabelText(/First name/), { target: { value: 'Riya' } });
    fireEvent.change(screen.getByLabelText(/Last name/), { target: { value: 'Shah' } });
    fireEvent.change(screen.getByLabelText(/Mobile/), { target: { value: '5551000' } });
    fireEvent.change(screen.getByLabelText(/Joining date/), { target: { value: '2026-10-01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(apiFetch).toHaveBeenCalledWith('/employees', expect.objectContaining({
      method: 'POST',
      body: expect.stringContaining('"doctorProfileId":"doctor-profile-1"'),
    })));
    expect(apiFetch.mock.calls.some(([path, options]) => (
      path === '/employees'
      && options?.method === 'POST'
      && JSON.parse(options.body).departmentId === 'department-cardio'
    ))).toBe(true);
  });

  it('saves optional joining documents after creating an employee', async () => {
    apiFetch.mockImplementation(async (path, options = {}) => {
      if (path === '/users/me') return jsonResponse({ username: 'hr-user', roles: ['HR'] });
      if (path === '/employees' && options.method === 'POST') return jsonResponse({ id: 'employee-1' });
      if (path.startsWith('/employees/employee-1/documents/')) return jsonResponse({ fileName: 'pan-card.pdf' });
      const responses = {
        '/employees': [],
        '/departments': [],
        '/designations': [],
        '/shifts': [],
        '/employee-types': [{ id: 'type-other', code: 'OTHER', name: 'Other', status: 'ACTIVE' }],
        '/doctors': [],
      };
      const body = Object.entries(responses).find(([key]) => path.startsWith(key))?.[1] || [];
      return jsonResponse(body);
    });

    render(<PayrollPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Employees' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Add employee', exact: true }));
    fireEvent.change(await screen.findByLabelText(/Employee type/), { target: { value: 'OTHER' } });
    fireEvent.change(screen.getByLabelText(/First name/), { target: { value: 'Riya' } });
    fireEvent.change(screen.getByLabelText(/Last name/), { target: { value: 'Shah' } });
    fireEvent.change(screen.getByLabelText(/Mobile/), { target: { value: '5551234567' } });
    fireEvent.change(screen.getByLabelText(/Joining date/), { target: { value: '2026-10-01' } });
    const panCardInput = screen.getByLabelText('PAN card');
    userEvent.upload(panCardInput, new File(['PAN'], 'pan-card.pdf', { type: 'application/pdf' }));
    expect(panCardInput.files).toHaveLength(1);
    expect(panCardInput.files[0]).toMatchObject({ name: 'pan-card.pdf', size: 3 });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(apiFetch).toHaveBeenCalledWith(
      '/employees/employee-1/documents/PAN_CARD',
      expect.objectContaining({ method: 'POST', body: expect.any(FormData) }),
    ));
  });

  it('creates a doctor employee with linked schedule details for the Doctor Schedule roster', async () => {
    apiFetch.mockImplementation(async (path, options = {}) => {
      const responses = {
        '/users/me': { username: 'hr-user', roles: ['HR'] },
        '/employees': [],
        '/departments': [],
        '/designations': [],
        '/shifts': [],
        '/employee-types': [{ id: 'type-doctor', code: 'DOCTOR', name: 'Doctor', status: 'ACTIVE' }],
        '/doctors': [],
      };
      if (path === '/employees' && options.method === 'POST') return jsonResponse({ id: 'employee-1' });
      const body = Object.entries(responses).find(([key]) => path.startsWith(key))?.[1] || [];
      return jsonResponse(body);
    });

    render(<PayrollPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Employees' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Add employee', exact: true }));
    fireEvent.change(await screen.findByLabelText(/Employee type/), { target: { value: 'DOCTOR' } });
    fireEvent.change(screen.getByLabelText(/First name/), { target: { value: 'Mira' } });
    fireEvent.change(screen.getByLabelText(/Last name/), { target: { value: 'Patel' } });
    fireEvent.change(screen.getByLabelText(/Mobile/), { target: { value: '5551234567' } });
    fireEvent.change(screen.getByLabelText(/Joining date/), { target: { value: '2026-10-01' } });
    fireEvent.change(screen.getByLabelText('Specialization'), { target: { value: 'Cardiology' } });
    fireEvent.change(screen.getByLabelText('Consultation fee'), { target: { value: '650' } });
    fireEvent.change(screen.getByLabelText(/^Available appointment times/), { target: { value: '09:00, 09:30' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(apiFetch).toHaveBeenCalledWith('/employees', expect.objectContaining({
      method: 'POST',
      body: expect.any(String),
    })));
    const [, request] = apiFetch.mock.calls.find(([path, options]) => (
      path === '/employees' && options?.method === 'POST'
    ));
    expect(JSON.parse(request.body)).toMatchObject({
      employeeType: 'DOCTOR',
      doctorProfileId: '',
      doctorConsultationFee: 650,
      doctorAvailableTimes: ['09:00', '09:30'],
      professionalInfo: { specialization: 'Cardiology' },
    });
  });

  it('shows a profile department in the department selector when no organization match exists', async () => {
    apiFetch.mockImplementation(async (path, options = {}) => {
      const responses = {
        '/users/me': { username: 'hr-user', roles: ['HR'] },
        '/employees': [],
        '/departments': [],
        '/designations': [],
        '/shifts': [],
        '/employee-types': [{ id: 'type-doctor', code: 'DOCTOR', name: 'Doctor', status: 'ACTIVE' }],
        '/doctors': [{
          id: 'doctor-profile-1', doctorName: 'Dr. Example', doctorSpecialistName: 'Cardiology',
          doctorDestination: 'Cardiology Unit',
        }],
      };
      if (path === '/employees' && options.method === 'POST') return jsonResponse({ id: 'employee-1' });
      const body = Object.entries(responses).find(([key]) => path.startsWith(key))?.[1] || [];
      return jsonResponse(body);
    });

    render(<PayrollPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Employees' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Add employee', exact: true }));
    fireEvent.change(screen.getByLabelText(/Employee type/), { target: { value: 'DOCTOR' } });
    fireEvent.change(screen.getByLabelText('Doctor profile'), { target: { value: 'doctor-profile-1' } });

    expect(screen.getByLabelText(/^Department/)).toHaveDisplayValue('Cardiology Unit');
    expect(screen.getByText(/Department from doctor profile: Cardiology Unit/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/First name/), { target: { value: 'Riya' } });
    fireEvent.change(screen.getByLabelText(/Last name/), { target: { value: 'Shah' } });
    fireEvent.change(screen.getByLabelText(/Mobile/), { target: { value: '5551000' } });
    fireEvent.change(screen.getByLabelText(/Joining date/), { target: { value: '2026-10-01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(apiFetch).toHaveBeenCalledWith('/employees', expect.objectContaining({
      method: 'POST',
      body: expect.stringContaining('"departmentName":"Cardiology Unit"'),
    })));
    const [, options] = apiFetch.mock.calls.find(([path, request]) => (
      path === '/employees' && request?.method === 'POST'
    ));
    expect(JSON.parse(options.body)).toMatchObject({
      departmentId: '',
      departmentName: 'Cardiology Unit',
      doctorProfileId: 'doctor-profile-1',
    });
  });

  it('limits an individual nurse to their own payslips', async () => {
    apiFetch.mockImplementation(async (path) => {
      const responses = {
        '/users/me': { username: 'nurse-one', roles: ['NURSE'] },
        '/payroll/me/payslips': [{
          id: 'slip-1', payslipNumber: 'PS-2026-10-1', month: '2026-10', netSalary: 57800,
          employeeName: 'Anita Singh', employeeCode: 'EMP-10026', designation: 'Nurse', department: 'Ward',
          grossSalary: 65000, totalDeduction: 7200,
          earnings: [{ name: 'Basic Salary', amount: 50000 }, { name: 'HRA', amount: 15000 }],
          deductions: [{ name: 'PF', amount: 5000 }, { name: 'TDS', amount: 2200 }],
        }],
      };
      const body = Object.entries(responses).find(([key]) => path.startsWith(key))?.[1] || [];
      return jsonResponse(body);
    });

    render(<PayrollPage />);

    expect(await screen.findByRole('heading', { name: 'Payslips' })).toBeInTheDocument();
    expect(await screen.findByText('PS-2026-10-1')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'View' }));
    expect(screen.getByText('Basic Salary')).toBeInTheDocument();
    expect(screen.getByText('PF')).toBeInTheDocument();
    expect(screen.getByText('Gross salary')).toBeInTheDocument();
    expect(screen.getAllByText('Net salary')[0]).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Employees' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Payroll runs' })).not.toBeInTheDocument();
    await waitFor(() => expect(apiFetch.mock.calls.some(([path]) => path === '/payroll/me/payslips')).toBe(true));
    expect(apiFetch.mock.calls.some(([path]) => path.startsWith('/employees'))).toBe(false);
  });

  it('lets employees submit an overtime allowance request for review', async () => {
    apiFetch.mockImplementation(async (path) => {
      if (path === '/users/me') return jsonResponse({ username: 'nurse-one', roles: ['NURSE'] });
      return jsonResponse({});
    });

    render(<PayrollPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Overtime allowances' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Request overtime' }));
    const overtimeDate = new Date().toISOString().slice(0, 10);
    fireEvent.change(screen.getByLabelText(/Overtime date/), { target: { value: overtimeDate } });
    fireEvent.change(screen.getByLabelText(/Hours/), { target: { value: '2.5' } });
    fireEvent.change(screen.getByLabelText(/Reason/), { target: { value: 'Emergency ward coverage' } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit overtime request' }));

    await waitFor(() => expect(payrollApi.requestOvertime).toHaveBeenCalledWith({
      overtimeDate,
      hours: 2.5,
      reason: 'Emergency ward coverage',
    }));
  });

  it('requires employees to save bank name, account number and IFSC before requesting overtime', async () => {
    apiFetch.mockImplementation(async (path) => {
      if (path === '/users/me') return jsonResponse({ username: 'nurse-one', roles: ['NURSE'] });
      return jsonResponse({});
    });
    payrollApi.myOvertimeBankDetails
      .mockResolvedValueOnce({ configured: false })
      .mockResolvedValueOnce({
        bank: 'Example Bank', bankAccountNumber: '123456789012', ifscCode: 'HDFC0001234', configured: true,
      });

    render(<PayrollPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Overtime allowances' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Request overtime' }));
    expect(screen.getByRole('button', { name: 'Submit overtime request' })).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Bank name'), { target: { value: 'Example Bank' } });
    fireEvent.change(screen.getByLabelText('Account number'), { target: { value: '123456789012' } });
    fireEvent.change(screen.getByLabelText('IFSC code'), { target: { value: 'HDFC0001234' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save payout bank details' }));

    await waitFor(() => expect(payrollApi.saveMyOvertimeBankDetails).toHaveBeenCalledWith({
      bank: 'Example Bank',
      bankAccountNumber: '123456789012',
      ifscCode: 'HDFC0001234',
    }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Submit overtime request' })).toBeEnabled());
  });

  it('lets HR approve overtime for optional inclusion in salary', async () => {
    const pending = {
      id: 'ot-1', employeeName: 'Anita Singh', employeeCode: 'EMP-10026', employeeRole: 'Nurse',
      payrollMonth: '2026-10', dailyAllowance: 10000,
      overtimeDate: '2026-10-04', hours: 2.5, reason: 'Emergency ward coverage', status: 'PENDING',
    };
    apiFetch.mockImplementation(async (path) => {
      if (path === '/users/me') return jsonResponse({ username: 'hr-user', roles: ['HR'] });
      return jsonResponse({});
    });
    payrollApi.overtimeRequests.mockResolvedValue([pending]);

    render(<PayrollPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Overtime allowances' }));
    expect(await screen.findByText('Anita Singh')).toBeInTheDocument();
    expect(screen.getByLabelText('Include in salary instead of separate payment')).not.toBeChecked();
    fireEvent.click(screen.getByLabelText('Include in salary instead of separate payment'));
    fireEvent.click(screen.getByRole('button', { name: 'Approve Anita Singh' }));

    await waitFor(() => expect(payrollApi.approveOvertimeRequest).toHaveBeenCalledWith(
      'ot-1', { includeInPayroll: true },
    ));
  });

  it('lets HR set a daily overtime allowance for a Payroll employee role', async () => {
    apiFetch.mockImplementation(async (path) => {
      if (path === '/users/me') return jsonResponse({ username: 'hr-user', roles: ['HR'] });
      return jsonResponse({});
    });

    render(<PayrollPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Overtime allowances' }));
    fireEvent.change(await screen.findByLabelText('Payroll role'), { target: { value: 'Doctor' } });
    fireEvent.change(screen.getByLabelText('Allowance per overtime day'), { target: { value: '10000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save allowance' }));

    await waitFor(() => expect(payrollApi.saveOvertimeSetting).toHaveBeenCalledWith({
      employeeRole: 'Doctor',
      dailyAllowance: 10000,
    }));
  });

  it('records a completed separate overtime payout with its date and reference', async () => {
    const approved = {
      id: 'ot-2', employeeName: 'Anita Singh', employeeCode: 'EMP-10026', payrollMonth: '2026-10',
      overtimeDate: '2026-10-04', hours: 2.5, reason: 'Emergency ward coverage',
      status: 'APPROVED', approvedAmount: 1250.75, includeInPayroll: false,
      payoutDetailsConfigured: true,
    };
    apiFetch.mockImplementation(async (path) => {
      if (path === '/users/me') return jsonResponse({ username: 'hr-user', roles: ['HR'] });
      return jsonResponse({});
    });

    payrollApi.overtimeRequests.mockResolvedValue([approved]);

    render(<PayrollPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Overtime allowances' }));
    expect(await screen.findByText('Anita Singh')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Payment reference for Anita Singh'), {
      target: { value: 'BANK-REF-01' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Mark paid Anita Singh' }));

    const paymentDate = new Date();
    const today = `${paymentDate.getFullYear()}-${String(paymentDate.getMonth() + 1).padStart(2, '0')}-${String(paymentDate.getDate()).padStart(2, '0')}`;
    await waitFor(() => expect(payrollApi.markOvertimePaid).toHaveBeenCalledWith('ot-2', {
      paymentDate: today,
      paymentReference: 'BANK-REF-01',
    }));
  });

  it('lets an overtime reviewer retrieve bank details only on demand', async () => {
    const pending = {
      id: 'ot-bank-1', employeeName: 'Anita Singh', employeeCode: 'EMP-10026', employeeRole: 'Nurse',
      payrollMonth: '2026-10', dailyAllowance: 10000, payoutDetailsConfigured: true,
      overtimeDate: '2026-10-04', hours: 2.5, reason: 'Emergency ward coverage', status: 'PENDING',
    };
    apiFetch.mockImplementation(async (path) => {
      if (path === '/users/me') return jsonResponse({ username: 'crm-user', roles: ['CRM_EXECUTIVE'] });
      return jsonResponse({});
    });
    payrollApi.overtimeRequests.mockResolvedValue([pending]);

    render(<PayrollPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Overtime allowances' }));
    fireEvent.click(await screen.findByRole('button', { name: 'View bank details' }));

    expect(await screen.findByLabelText('Payout bank details for Anita Singh')).toHaveTextContent(
      'Account: 123456789012',
    );
    expect(payrollApi.overtimePayoutDetails).toHaveBeenCalledWith('ot-bank-1');
  });

  it('previews employee pay and lets the maker request payroll approval', async () => {
    apiFetch.mockImplementation(async (path) => {
      const responses = {
        '/users/me': { username: 'hr-user', roles: ['HR'] },
        '/hr/dashboard': {},
        '/payroll?month=2026-10': [{
          id: 'run-1', month: '2026-10', status: 'CALCULATED', createdBy: 'hr-user', employeeCount: 1,
          totalGross: 125000, totalDeduction: 17800, totalNet: 107200,
          items: [{
            employeeName: 'Rahul Sharma', employeeType: 'DOCTOR',
            employeeCode: 'DT-100',
            paidDays: 29,
            grossSalary: 125000, totalDeduction: 17800, netSalary: 107200,
            deductions: [
              { code: 'PF', name: 'Provident Fund', amount: 5000 },
              { code: 'ESI', name: 'Employee ESI', amount: 1000 },
              { code: 'PT', name: 'Professional Tax', amount: 200 },
              { code: 'TDS', name: 'TDS', amount: 11600 },
            ],
          }],
        }],
      };
      const body = Object.entries(responses).find(([key]) => path.startsWith(key))?.[1] || {};
      return jsonResponse(body);
    });

    render(<PayrollPage />);
    expect(await screen.findByText('Total employees')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Payroll month'), { target: { value: '2026-10' } });
    fireEvent.click(screen.getByRole('button', { name: 'Payroll', exact: true }));
    fireEvent.click(await screen.findByRole('button', { name: 'Preview' }));
    expect(await screen.findByText('Rahul Sharma')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Review payroll' })).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Payroll progress' })).toBeInTheDocument();
    expect(screen.getByText('Paid days')).toBeInTheDocument();
    expect(screen.getByText('PF')).toBeInTheDocument();
    expect(screen.getAllByText('Gross')[0]).toBeInTheDocument();
    expect(screen.getAllByText('Net pay')[0]).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Request approval' }));
    await waitFor(() => expect(apiFetch.mock.calls.some(([path, options]) =>
      path === '/payroll/run-1/request-approval' && options?.method === 'POST')).toBe(true));
  });

  it('shows the server explanation when payroll calculation needs salary setup', async () => {
    apiFetch.mockImplementation(async (path, options = {}) => {
      if (path === '/users/me') return jsonResponse({ username: 'hr-user', roles: ['HR'] });
      if (path === '/payroll?month=2026-10') {
        return jsonResponse([{
          id: 'run-1', month: '2026-10', status: 'DRAFT', employeeCount: 0,
          totalGross: 0, totalDeduction: 0, totalNet: 0,
        }]);
      }
      if (path === '/payroll/run-1/calculate' && options.method === 'POST') {
        return {
          ok: false,
          status: 422,
          headers: { get: () => 'application/problem+json' },
          json: async () => ({
            status: 422,
              message: 'Payroll was not calculated. These active employee(s) need an active salary structure covering the full payroll month: DT-100 (Dr Example) is missing an active salary structure covering the full payroll month (2026-10). Open Salary → Salary Structures, assign each employee an active structure whose effective dates cover the entire month, then calculate again. After calculation succeeds, the CRM team can review and approve the payroll run.',
          }),
        };
      }
      return jsonResponse({});
    });

    render(<PayrollPage />);
    fireEvent.change(await screen.findByLabelText('Payroll month'), { target: { value: '2026-10' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Payroll', exact: true }));
    fireEvent.click(await screen.findByRole('button', { name: 'Calculate' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Payroll was not calculated. These active employee(s) need an active salary structure covering the full payroll month: DT-100 (Dr Example) is missing an active salary structure covering the full payroll month (2026-10). Open Salary → Salary Structures, assign each employee an active structure whose effective dates cover the entire month, then calculate again. After calculation succeeds, the CRM team can review and approve the payroll run.',
    );
    expect(screen.getByRole('link', { name: 'Open Salary Structures' }))
      .toHaveAttribute('href', '/AdminDashboard?section=salary&salaryView=structures');
    expect(screen.getByRole('alert')).not.toHaveTextContent('Unprocessable Entity');
  });

  it('reloads the saved payroll run after a duplicate-run conflict', async () => {
    const month = new Date().toISOString().slice(0, 7);
    let payrollHistoryReads = 0;
    apiFetch.mockImplementation(async (path, options = {}) => {
      if (path === '/users/me') return jsonResponse({ username: 'hr-user', roles: ['HR'] });
      if (path.startsWith('/payroll?month=')) {
        payrollHistoryReads += 1;
        return jsonResponse(payrollHistoryReads === 1 ? [] : [{
          id: 'saved-run', month, status: 'DRAFT', employeeCount: 0,
          totalGross: 0, totalDeduction: 0, totalNet: 0,
        }]);
      }
      if (path === '/payroll/run' && options.method === 'POST') {
        return {
          ok: false,
          status: 409,
          headers: { get: () => 'application/problem+json' },
          json: async () => ({
            status: 409,
            message: `A payroll run for ${month} already exists (run ID: saved-run, status: DRAFT). The run is still saved. Open Payroll History to continue it; no new run was created.`,
          }),
        };
      }
      return jsonResponse({});
    });

    render(<PayrollPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Payroll', exact: true }));
    fireEvent.click(await screen.findByRole('button', { name: 'Create payroll' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The existing run has been reloaded in Payroll History below.',
    );
    expect(await screen.findByRole('button', { name: 'Calculate' })).toBeInTheDocument();
    expect(payrollHistoryReads).toBe(2);
  });

  it('allows CRM staff to review and approve calculated payroll without calculation or payroll-management actions', async () => {
    apiFetch.mockImplementation(async (path, options = {}) => {
      if (path === '/users/me') {
        return jsonResponse({ username: 'crm-user', roles: ['CRM_EXECUTIVE'] });
      }
      if (path.startsWith('/payroll?month=')) {
        return jsonResponse([{
          id: 'run-1', month: '2026-10', status: 'PENDING_APPROVAL',
          createdBy: 'payroll-maker@example.com', employeeCount: 1,
          totalGross: 1000, totalDeduction: 100, totalNet: 900, items: [],
        }]);
      }
      if (path === '/payroll/run-1/approve' && options.method === 'POST') {
        return jsonResponse({ id: 'run-1', status: 'APPROVED' });
      }
      return jsonResponse({});
    });

    render(<PayrollPage />);
    expect(await screen.findByRole('button', { name: 'Payroll', exact: true })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Preview' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Calculate' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reject' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Preview' }));
    expect(await screen.findByRole('button', { name: 'Approve payroll' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Back to process' }));

    fireEvent.click(screen.getByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(apiFetch.mock.calls.some(([path, options]) =>
      path === '/payroll/run-1/approve' && options?.method === 'POST')).toBe(true));
  });

  it('loads all pay periods in Payroll History and exits an open payroll preview', async () => {
    apiFetch.mockImplementation(async (path) => {
      if (path === '/users/me') return jsonResponse({ username: 'admin', roles: ['HOSPITAL_ADMIN'] });
      if (path.startsWith('/payroll?month=')) {
        return jsonResponse([{
          id: 'run-current', month: '2026-10', status: 'PAID', employeeCount: 1,
          totalGross: 1000, totalDeduction: 100, totalNet: 900, items: [],
        }]);
      }
      if (path === '/payroll') {
        return jsonResponse([
          { id: 'run-current', month: '2026-10', status: 'PAID', employeeCount: 1, totalGross: 1000, totalDeduction: 100, totalNet: 900, items: [] },
          { id: 'run-previous', month: '2026-09', status: 'PAID', employeeCount: 2, totalGross: 2000, totalDeduction: 200, totalNet: 1800, items: [] },
        ]);
      }
      return jsonResponse([]);
    });

    render(<PayrollPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Payroll', exact: true }));
    fireEvent.click(await screen.findByRole('button', { name: 'View paid run' }));
    expect(await screen.findByRole('heading', { name: 'Review payroll' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Payroll History' }));

    expect(await screen.findByRole('heading', { name: 'Payroll History' })).toBeInTheDocument();
    expect(await screen.findByText('2026-09')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Review payroll' })).not.toBeInTheDocument();
    await waitFor(() => expect(apiFetch.mock.calls.some(([path]) => path === '/payroll')).toBe(true));
  });

  it('limits a payroll approver account to payroll approval, history and overtime', async () => {
    apiFetch.mockImplementation(async (path) => {
      if (path === '/users/me') return jsonResponse({ username: 'payroll.approver', roles: ['CRM_EXECUTIVE'] });
      if (path.startsWith('/payroll?month=')) {
        return jsonResponse([{
          id: 'run-1', month: '2026-10', status: 'PENDING_APPROVAL', createdBy: 'payroll-maker@example.com',
          employeeCount: 1, totalGross: 1000, totalDeduction: 100, totalNet: 900, items: [],
        }]);
      }
      return jsonResponse([]);
    });

    render(<PayrollPage />);

    const navigation = await screen.findByRole('navigation', { name: 'HR workspace' });
    expect(navigation).toHaveTextContent('Payroll');
    expect(navigation).toHaveTextContent('Payroll Approval');
    expect(navigation).toHaveTextContent('Payroll History');
    expect(navigation).not.toHaveTextContent('Leave');
    expect(navigation).toHaveTextContent('Overtime allowances');
    expect(navigation).not.toHaveTextContent('Payslips');
    expect(screen.queryByRole('button', { name: 'Calculate' })).not.toBeInTheDocument();
  });

  it('opens the finance approval queue from the Payroll Approval shortcut', async () => {
    apiFetch.mockImplementation(async (path) => {
      if (path === '/users/me') return jsonResponse({ username: 'finance-user', roles: ['FINANCE'] });
      if (path.startsWith('/payroll?month=')) {
        return jsonResponse([{
          id: 'run-pending', month: '2026-10', status: 'PENDING_APPROVAL',
          employeeCount: 2, totalGross: 2500, totalDeduction: 300, totalNet: 2200, items: [],
        }]);
      }
      return jsonResponse([]);
    });

    render(<PayrollPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Payroll', exact: true }));
    fireEvent.click(screen.getByRole('button', { name: 'Payroll Approval' }));

    expect(await screen.findByRole('heading', { name: 'Pending approval queue' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Generate brief' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Review details/ })).toBeInTheDocument();
  });

  it('sends aggregate approval totals to the verified local Ollama model only', async () => {
    const originalFetch = global.fetch;
    global.fetch = jest.fn(async (url) => {
      if (url.endsWith('/api/tags')) {
        return { ok: true, json: async () => ({ models: [{ name: 'llama3.2:latest' }] }) };
      }
      return { ok: true, json: async () => ({ message: { content: 'One payroll run is waiting for review.' } }) };
    });

    try {
      apiFetch.mockImplementation(async (path) => {
        if (path === '/users/me') return jsonResponse({ username: 'finance-user', roles: ['FINANCE'] });
        if (path.startsWith('/payroll?month=')) {
          return jsonResponse([{
            id: 'run-pending', month: '2026-10', status: 'PENDING_APPROVAL',
            employeeCount: 2, totalGross: 2500, totalDeduction: 300, totalNet: 2200,
            items: [{ employeeName: 'Private Employee', flags: [] }],
          }]);
        }
        return jsonResponse([]);
      });

      render(<PayrollPage />);
      fireEvent.click(await screen.findByRole('button', { name: 'Payroll', exact: true }));
      fireEvent.click(screen.getByRole('button', { name: 'Payroll Approval' }));
      fireEvent.click(await screen.findByRole('button', { name: 'Generate brief' }));

      expect(await screen.findByText('One payroll run is waiting for review.')).toBeInTheDocument();
      const chatCall = global.fetch.mock.calls.find(([url]) => url.endsWith('/api/chat'));
      expect(chatCall[0]).toBe('http://localhost:11434/api/chat');
      const requestBody = JSON.parse(chatCall[1].body);
      const financeTotals = JSON.parse(requestBody.messages[1].content);
      expect(financeTotals.pendingNetTotal).toBe(2200);
      expect(requestBody.messages[1].content).not.toContain('Private Employee');
    } finally {
      global.fetch = originalFetch;
    }
  });
});
