import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { api as payrollApi } from '../payrollDesk/payrollApi';
import StaffShiftsPage from './StaffShiftsPage';

jest.mock('../payrollDesk/payrollApi', () => ({
  api: {
    employees: jest.fn(),
    shiftAttendance: jest.fn(),
    createShiftAttendance: jest.fn(),
    cancelShiftAttendance: jest.fn(),
    updateShiftAttendance: jest.fn(),
  },
}));

beforeEach(() => {
  payrollApi.employees.mockResolvedValue([]);
  payrollApi.shiftAttendance.mockResolvedValue([]);
  payrollApi.createShiftAttendance.mockResolvedValue({});
  payrollApi.cancelShiftAttendance.mockResolvedValue({});
  payrollApi.updateShiftAttendance.mockResolvedValue({});
});
afterEach(() => jest.clearAllMocks());

test('records doctor check-in and check-out against the scheduled shift', async () => {
  const date = new Date();
  const shiftDate = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  let currentShift = {
    shiftId: 'shift-1', employeeCode: 'doctor-1', employeeName: 'Dr Example',
    employeeRole: 'Doctor', department: 'General Medicine', workDate: shiftDate,
    scheduledStart: '08:00', scheduledEnd: '16:00', shiftStatus: 'SCHEDULED',
    checkInAt: null, checkOutAt: null,
  };
  payrollApi.shiftAttendance.mockImplementation(async () => [currentShift]);
  payrollApi.updateShiftAttendance.mockImplementation(async (_id, action) => {
    currentShift = {
      ...currentShift,
      shiftStatus: action === 'check-in' ? 'ON_DUTY' : 'COMPLETED',
      ...(action === 'check-in' ? { checkInAt: new Date().toISOString() } : { checkOutAt: new Date().toISOString() }),
    };
    return {
      id: currentShift.shiftId,
      staffName: currentShift.employeeName,
      status: currentShift.shiftStatus,
    };
  });

  render(<StaffShiftsPage />);

  fireEvent.click(await screen.findByRole('button', { name: 'Check in' }));
  expect(await screen.findByRole('button', { name: 'Check out' })).toBeInTheDocument();
  expect(payrollApi.updateShiftAttendance).toHaveBeenCalledWith('shift-1', 'check-in');

  fireEvent.click(screen.getByRole('button', { name: 'Check out' }));
  await waitFor(() => expect(payrollApi.updateShiftAttendance).toHaveBeenCalledWith('shift-1', 'check-out'));
  expect(await screen.findByText('COMPLETED')).toBeInTheDocument();
});

test('schedules a payroll nurse by employee code and excludes non-nurse employees', async () => {
  payrollApi.employees.mockResolvedValue([
    { id: 101, code: 'NR-000101', name: 'Existing Nurse', department: 'Ward A', role: 'Nurse' },
    { id: 102, code: 'DT-000102', name: 'Dr Example', department: 'Cardiology', role: 'Doctor' },
  ]);

  render(<StaffShiftsPage />);
  fireEvent.click(await screen.findByRole('button', { name: /schedule shift/i }));
  fireEvent.change(await screen.findByLabelText('Nurse'), { target: { value: 'NR-000101' } });
  expect(screen.getByLabelText('Staff name')).toHaveValue('Existing Nurse');
  expect(screen.getByLabelText('Staff name')).toHaveAttribute('readonly');
  expect(screen.getByLabelText('Department')).toHaveValue('Ward A');
  expect(screen.getByLabelText('Department')).toHaveAttribute('readonly');
  expect(screen.getByRole('option', { name: /NR-000101 · Existing Nurse/ })).toBeInTheDocument();
  expect(screen.queryByRole('option', { name: /DT-000102/ })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Save shift' }));

  expect(payrollApi.employees).toHaveBeenCalled();
  await waitFor(() => expect(payrollApi.createShiftAttendance).toHaveBeenCalledWith(expect.objectContaining({
    staffId: 'NR-000101',
    staffName: 'Existing Nurse',
    staffRole: 'Nurse',
    department: 'Ward A',
  })));
});
