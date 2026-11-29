import React, { useCallback, useEffect, useState } from 'react';
import { Check, Clock3, Plus, X } from 'lucide-react';
import { api as payrollApi } from '../../payrollDesk/payrollApi';
import { HrDataTable, HrPanelHeading, HrStatusBadge, formatMoney } from '../hrUi';
import OvertimePayoutDetails from './OvertimePayoutDetails';
import '../../Operations/PayrollPage.css';

const today = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

export default function OvertimeAllowances({ canApprove, canConfigure = false, title = 'Overtime requests' }) {
  const [requests, setRequests] = useState([]);
  const [employeeAllowance, setEmployeeAllowance] = useState(null);
  const [bankDetails, setBankDetails] = useState(null);
  const [settings, setSettings] = useState([]);
  const [roles, setRoles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [showRequest, setShowRequest] = useState(false);
  const [settingRole, setSettingRole] = useState('');
  const [dailyAllowance, setDailyAllowance] = useState('');
  const [includeInPayroll, setIncludeInPayroll] = useState({});
  const [payments, setPayments] = useState({});
  const [payoutDetails, setPayoutDetails] = useState({});
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      if (canApprove) {
        setRequests(await payrollApi.overtimeRequests());
      } else {
        const [requestList, allowance, employeeBankDetails] = await Promise.all([
          payrollApi.myOvertimeRequests(),
          payrollApi.myOvertimeAllowance(),
          payrollApi.myOvertimeBankDetails(),
        ]);
        setRequests(requestList);
        setEmployeeAllowance(allowance);
        setBankDetails(employeeBankDetails);
      }
      if (canConfigure) {
        const [configuredSettings, availableRoles] = await Promise.all([
          payrollApi.overtimeSettings(),
          payrollApi.overtimeRoles(),
        ]);
        setSettings(configuredSettings);
        setRoles(availableRoles);
      }
    } catch (requestError) {
      setError(requestError.message || 'Could not load overtime allowance requests');
    } finally {
      setLoading(false);
    }
  }, [canApprove, canConfigure]);

  useEffect(() => { void refresh(); }, [refresh]);

  const requestAllowance = async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setSubmitting(true);
    setError('');
    setNotice('');
    try {
      await payrollApi.requestOvertime({
        overtimeDate: form.get('overtimeDate'),
        hours: Number(form.get('hours')),
        reason: form.get('reason'),
      });
      setShowRequest(false);
      setNotice('Overtime request submitted for approval.');
      await refresh();
    } catch (requestError) {
      setError(requestError.message || 'Could not submit overtime allowance request');
    } finally {
      setSubmitting(false);
    }
  };

  const decide = async (requestRecord, decision) => {
    setSubmitting(true);
    setError('');
    setNotice('');
    try {
      if (decision === 'approve') {
        await payrollApi.approveOvertimeRequest(requestRecord.id, {
          includeInPayroll: Boolean(includeInPayroll[requestRecord.id]),
        });
        setNotice(includeInPayroll[requestRecord.id]
          ? 'Overtime approved for inclusion in the matching payroll.'
          : 'Overtime approved for separate payment.');
      } else {
        await payrollApi.rejectOvertimeRequest(requestRecord.id);
        setNotice('Overtime request rejected.');
      }
      await refresh();
    } catch (requestError) {
      setError(requestError.message || 'Could not update overtime allowance request');
    } finally {
      setSubmitting(false);
    }
  };

  const saveSetting = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    setError('');
    setNotice('');
    try {
      await payrollApi.saveOvertimeSetting({
        employeeRole: settingRole,
        dailyAllowance: Number(dailyAllowance),
      });
      setNotice(`Per-diem allowance saved for ${settingRole}.`);
      setDailyAllowance('');
      await refresh();
    } catch (requestError) {
      setError(requestError.message || 'Could not save the role allowance');
    } finally {
      setSubmitting(false);
    }
  };

  const markPaid = async (requestRecord) => {
    const payment = payments[requestRecord.id] || {};
    setSubmitting(true);
    setError('');
    setNotice('');
    try {
      await payrollApi.markOvertimePaid(requestRecord.id, {
        paymentDate: payment.paymentDate || today(),
        paymentReference: payment.paymentReference || '',
      });
      setNotice('Separate overtime payment recorded as paid.');
      await refresh();
    } catch (requestError) {
      setError(requestError.message || 'Could not record overtime payment');
    } finally {
      setSubmitting(false);
    }
  };

  const togglePayoutDetails = async (requestRecord) => {
    if (payoutDetails[requestRecord.id]) {
      setPayoutDetails((current) => {
        const next = { ...current };
        delete next[requestRecord.id];
        return next;
      });
      return;
    }
    setError('');
    try {
      const details = await payrollApi.overtimePayoutDetails(requestRecord.id);
      setPayoutDetails((current) => ({ ...current, [requestRecord.id]: details }));
    } catch (requestError) {
      setError(requestError.message || 'Could not load employee payout bank details');
    }
  };

  const paymentSummary = (row) => {
    if (row.status === 'PAID') {
      return `Paid ${row.paymentDate || ''}${row.paymentReference ? ` · ${row.paymentReference}` : ''}`;
    }
    if (row.status === 'INCLUDED_IN_PAYROLL') return `Included in payroll ${row.payrollMonth}`;
    if (row.status === 'APPROVED' && row.includeInPayroll) return 'Included when payroll is run';
    return '—';
  };

  const columns = [
    ...(canApprove ? [{ key: 'employeeName', label: 'Employee', render: (row) => (
      <span><strong>{row.employeeName || '—'}</strong><br />{row.employeeCode || '—'}</span>
    ) }, { key: 'employeeRole', label: 'Payroll role' }, {
      key: 'payoutDetails',
      label: 'Payout bank details',
      render: (row) => row.payoutDetailsConfigured ? <div>
        <button type="button" className="hr-text-button" onClick={() => togglePayoutDetails(row)}>
          {payoutDetails[row.id] ? 'Hide bank details' : 'View bank details'}
        </button>
        {payoutDetails[row.id] && <div aria-label={`Payout bank details for ${row.employeeName}`}>
          <div>Bank: {payoutDetails[row.id].bank || '—'}</div>
          <div>Account: {payoutDetails[row.id].bankAccountNumber || '—'}</div>
          <div>IFSC: {payoutDetails[row.id].ifscCode || '—'}</div>
        </div>}
      </div> : <span>Missing bank details</span>,
    }] : []),
    { key: 'overtimeDate', label: 'Overtime date' },
    { key: 'hours', label: 'Hours' },
    { key: 'reason', label: 'Reason' },
    { key: 'payrollMonth', label: 'Payroll month' },
    { key: 'dailyAllowance', label: 'Per-diem allowance', render: (row) => (
      row.dailyAllowance == null ? 'Not configured' : `${formatMoney(row.dailyAllowance)} / day`
    ) },
    { key: 'approvedAmount', label: 'Approved amount', render: (row) => (
      row.approvedAmount == null ? 'Pending review' : formatMoney(row.approvedAmount)
    ) },
    { key: 'status', label: 'Status', render: (row) => <HrStatusBadge value={row.status} /> },
    ...(canApprove ? [
      { key: 'payment', label: 'Payment', render: paymentSummary },
      { key: 'actions', label: 'Review / payment', render: (row) => row.status === 'PENDING'
        ? <div className="hr-overtime-decision">
          <label className="hr-overtime-payroll-choice">
            <input type="checkbox" checked={Boolean(includeInPayroll[row.id])}
              onChange={(event) => setIncludeInPayroll((current) => ({
                ...current, [row.id]: event.target.checked,
              }))} />
            Include in salary instead of separate payment
          </label>
          <button type="button" className="hr-text-button positive"
            disabled={submitting || !(Number(row.dailyAllowance) > 0)
              || (!includeInPayroll[row.id] && !row.payoutDetailsConfigured)}
            onClick={() => decide(row, 'approve')} aria-label={`Approve ${row.employeeName}`}>
            <Check size={16} /> Approve
          </button>
          <button type="button" className="hr-text-button negative" disabled={submitting}
            onClick={() => decide(row, 'reject')} aria-label={`Reject ${row.employeeName}`}>
            <X size={16} /> Reject
          </button>
        </div> : row.status === 'APPROVED' && !row.includeInPayroll
          ? <div className="hr-overtime-decision">
            <input aria-label={`Payment date for ${row.employeeName}`} type="date" max={today()}
              value={payments[row.id]?.paymentDate || today()}
              onChange={(event) => setPayments((current) => ({
                ...current,
                [row.id]: { ...current[row.id], paymentDate: event.target.value },
              }))} />
            <input aria-label={`Payment reference for ${row.employeeName}`} type="text" maxLength="100"
              placeholder="Payment reference (optional)"
              value={payments[row.id]?.paymentReference || ''}
              onChange={(event) => setPayments((current) => ({
                ...current,
                [row.id]: { ...current[row.id], paymentReference: event.target.value },
              }))} />
            <button type="button" className="hr-text-button positive"
              disabled={submitting || !row.payoutDetailsConfigured}
              onClick={() => markPaid(row)} aria-label={`Mark paid ${row.employeeName}`}>
              <Check size={16} /> Mark paid
            </button>
          </div> : '—',
      },
    ] : []),
  ];

  return <section className="hr-panel">
    <HrPanelHeading title={title}
      description={canApprove
        ? 'Review requests across all periods. The role-based daily rate is fixed by HR; separate payment is the default.'
        : 'Request overtime already worked. Each request covers one overtime date at the per-diem rate set for your Payroll role.'}
      action={!canApprove && <button className="hr-button primary" onClick={() => setShowRequest((open) => !open)}>
        <Plus size={16} /> Request overtime
      </button>} />
    {canConfigure && <section className="hr-overtime-settings">
      <HrPanelHeading title="Role-based overtime setup"
        description="Set the per-diem allowance paid for one approved overtime date." />
      <form className="hr-overtime-setting-form" onSubmit={saveSetting}>
        <label className="hr-field"><span>Payroll role *</span>
          <select aria-label="Payroll role" required value={settingRole}
            onChange={(event) => setSettingRole(event.target.value)}>
            <option value="">Select role</option>
            {roles.map((role) => <option key={role} value={role}>{role}</option>)}
          </select>
        </label>
        <label className="hr-field"><span>Allowance per overtime day (₹) *</span>
          <input aria-label="Allowance per overtime day" type="number" min="0.01" step="0.01" required
            value={dailyAllowance} onChange={(event) => setDailyAllowance(event.target.value)} />
        </label>
        <button className="hr-button primary" type="submit"
          disabled={submitting || !settingRole || !(Number(dailyAllowance) > 0)}>Save allowance</button>
      </form>
      {settings.length > 0 && <HrDataTable rows={settings} columns={[
        { key: 'employeeRole', label: 'Payroll role' },
        { key: 'dailyAllowance', label: 'Per-diem allowance', render: (row) => formatMoney(row.dailyAllowance) },
        { key: 'updatedBy', label: 'Last updated by' },
        { key: 'edit', label: 'Action', render: (row) => <button type="button" className="hr-text-button"
          onClick={() => { setSettingRole(row.employeeRole); setDailyAllowance(String(row.dailyAllowance)); }}>
          Edit
        </button> },
      ]} />}
      {settings.length === 0 && !loading && <p className="hr-overtime-empty-settings">No role allowances configured yet.</p>}
    </section>}
    {canApprove && <p className="hr-overtime-payment-note">
      Record a payment only after the separate transfer has been completed. Payroll does not initiate bank transfers.
    </p>}
    {!canApprove && <p className="hr-overtime-payment-note">
      {employeeAllowance?.configured
        ? `Your ${employeeAllowance.employeeRole} per-diem rate is ${formatMoney(employeeAllowance.dailyAllowance)} per overtime date.`
        : 'A per-diem rate has not been configured for your Payroll role yet; contact HR before submitting.'}
      {!bankDetails?.configured && ' Add your bank name, account number, and IFSC code below before submitting a request.'}
    </p>}
    {!canApprove && <OvertimePayoutDetails details={bankDetails} onSaved={refresh} />}
    {error && <div className="hr-alert error" role="alert">{error}</div>}
    {notice && <div className="hr-alert success" role="status">{notice}</div>}
    {showRequest && <form className="hr-overtime-form" onSubmit={requestAllowance}>
      <label className="hr-field"><span>Overtime date *</span>
        <input name="overtimeDate" type="date" max={today()} required />
      </label>
      <label className="hr-field"><span>Hours *</span>
        <input name="hours" type="number" min="0.25" max="24" step="0.25" required />
      </label>
      <label className="hr-field"><span>Reason *</span>
        <input name="reason" maxLength="500" required />
      </label>
      <button className="hr-button primary" type="submit"
        disabled={submitting || !employeeAllowance?.configured || !bankDetails?.configured}>
        <Clock3 size={16} /> Submit overtime request
      </button>
    </form>}
    {loading ? <div className="hr-loading" role="status">Loading overtime requests…</div>
      : <HrDataTable rows={requests} columns={columns}
        emptyTitle="No overtime requests"
        emptyDetail={canApprove ? 'There are no overtime requests to review.' : 'Your overtime requests will appear here for status tracking.'} />}
  </section>;
}
