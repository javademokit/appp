import { render, screen } from '@testing-library/react';
import { apiFetch } from '../API/api';
import PayrollDesk from './PayrollDesk';

jest.mock('../API/api', () => ({ apiFetch: jest.fn() }));
jest.mock('./Dashboard.jsx', () => () => null);
jest.mock('./Attendance.jsx', () => () => null);
jest.mock('./Payroll.jsx', () => () => null);
jest.mock('./Structures.jsx', () => () => null);
jest.mock('./Employees.jsx', () => () => null);
jest.mock('./LeaveApprovals.jsx', () => () => null);
jest.mock('../pages/payroll/OvertimeAllowances', () => ({
  __esModule: true,
  default: ({ canApprove, canConfigure }) => (
    <div data-testid="overtime-panel">{`approve=${canApprove};configure=${canConfigure}`}</div>
  ),
}));

afterEach(() => jest.clearAllMocks());

test('opens the overtime review tab for CRM and Finance without granting setup access', async () => {
  apiFetch.mockResolvedValue({
    ok: true,
    json: async () => ({ roles: ['CRM_EXECUTIVE'] }),
  });

  render(<PayrollDesk initialTab="run" />);

  expect(await screen.findByTestId('overtime-panel')).toHaveTextContent(
    'approve=true;configure=false',
  );
  expect(screen.getByRole('button', { name: 'Overtime approvals' })).toHaveClass('on');
});

test('allows HR to configure role-based per-diem rates', async () => {
  apiFetch.mockResolvedValue({
    ok: true,
    json: async () => ({ roles: ['HR'] }),
  });

  render(<PayrollDesk initialTab="overtime" />);

  expect(await screen.findByTestId('overtime-panel')).toHaveTextContent(
    'approve=true;configure=true',
  );
});
