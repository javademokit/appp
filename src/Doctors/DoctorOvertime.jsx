import { useCallback, useEffect, useState } from 'react';
import { api as payrollApi } from '../payrollDesk/payrollApi';
import OvertimePayoutDetails from '../pages/payroll/OvertimePayoutDetails';

const today = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

const formatMoney = (value) => new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
}).format(Number(value) || 0);

const label = (value) => String(value || 'PENDING').replaceAll('_', ' ').toLowerCase()
  .replace(/\b\w/g, (letter) => letter.toUpperCase());

export default function DoctorOvertime() {
  const [requests, setRequests] = useState([]);
  const [allowance, setAllowance] = useState(null);
  const [bankDetails, setBankDetails] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [requestList, employeeAllowance, employeeBankDetails] = await Promise.all([
        payrollApi.myOvertimeRequests(),
        payrollApi.myOvertimeAllowance(),
        payrollApi.myOvertimeBankDetails(),
      ]);
      setRequests(requestList);
      setAllowance(employeeAllowance);
      setBankDetails(employeeBankDetails);
    } catch (requestError) {
      setError(requestError.message || 'Could not load overtime requests.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const submit = async (event) => {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setSubmitting(true);
    setError('');
    setNotice('');
    try {
      await payrollApi.requestOvertime({
        overtimeDate: form.get('overtimeDate'),
        hours: Number(form.get('hours')),
        reason: form.get('reason'),
      });
      formElement.reset();
      setNotice('Overtime request sent to Payroll for approval.');
      await refresh();
    } catch (requestError) {
      setError(requestError.message || 'Could not submit overtime request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="doctor-panel doctor-overtime-panel">
      <div className="doctor-panel-heading">
        <div><h2>Apply for overtime</h2>
          <p>Request payment for overtime already worked. Separate payment is the default.</p></div>
      </div>
      <OvertimePayoutDetails details={bankDetails} onSaved={refresh} />
      <form className="doctor-overtime-form" onSubmit={submit}>
        <label>Overtime date
          <input aria-label="Overtime date" name="overtimeDate" type="date" max={today()} required />
        </label>
        <label>Hours worked
          <input aria-label="Hours worked" name="hours" type="number" min="0.25" max="24" step="0.25" required />
        </label>
        <label className="doctor-overtime-reason">Reason
          <textarea aria-label="Reason" name="reason" maxLength="500" required />
        </label>
        <button className="doctor-submit" type="submit"
          disabled={submitting || !allowance?.configured || !bankDetails?.configured || loading}>
          {submitting ? 'Submitting…' : 'Submit overtime request'}
        </button>
      </form>
      <p className="doctor-overtime-note">
        {allowance?.configured
          ? `Your ${allowance.employeeRole} per-diem rate is ${formatMoney(allowance.dailyAllowance)} per overtime date. Each request covers one completed date; hours are recorded for review and do not change the daily rate.`
          : 'A per-diem rate has not been configured for your Payroll role yet; contact HR before submitting.'}
        {' '}Payroll may optionally include the approved amount in your salary instead of paying it separately.
        {' '}Save payout bank details above before submitting.
      </p>
      {error && <p className="doctor-alert error" role="alert">{error}</p>}
      {notice && <p className="doctor-alert success" role="status">{notice}</p>}
      <h3 className="doctor-overtime-history-title">Overtime request history</h3>
      {loading ? <p className="doctor-empty" role="status">Loading overtime requests…</p>
        : requests.length === 0 ? <p className="doctor-empty">Your overtime requests will appear here.</p>
          : <div className="doctor-table-scroll">
            <table className="doctor-table">
              <thead><tr><th>Date</th><th>Hours</th><th>Reason</th><th>Approved amount</th><th>Status</th><th>Payment</th></tr></thead>
              <tbody>{requests.map((request) => (
                <tr key={request.id}>
                  <td>{request.overtimeDate}</td>
                  <td>{request.hours}</td>
                  <td>{request.reason}</td>
                  <td>{request.approvedAmount == null ? '—' : formatMoney(request.approvedAmount)}</td>
                  <td>{label(request.status)}</td>
                  <td>{request.status === 'PAID'
                    ? `Paid ${request.paymentDate || ''}${request.paymentReference ? ` · ${request.paymentReference}` : ''}`
                    : request.status === 'INCLUDED_IN_PAYROLL'
                      ? `Included in payroll ${request.payrollMonth}`
                      : request.status === 'APPROVED' && request.includeInPayroll
                        ? `Included in payroll ${request.payrollMonth}`
                        : '—'}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>}
    </section>
  );
}
