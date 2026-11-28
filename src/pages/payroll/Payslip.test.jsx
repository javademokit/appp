import { fireEvent, render, screen } from '@testing-library/react';
import { PayslipDetails } from './Payslip';

test('prints the selected HR payroll payslip', () => {
  const print = jest.spyOn(window, 'print').mockImplementation(() => {});
  render(<PayslipDetails payslip={{ employeeName: 'Ananya Iyer', month: 'November 2026' }} />);

  fireEvent.click(screen.getByRole('button', { name: 'Print Payslip' }));

  expect(print).toHaveBeenCalledTimes(1);
  print.mockRestore();
});
