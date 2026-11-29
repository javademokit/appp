import { useEffect, useState } from 'react';
import { api as payrollApi } from '../../payrollDesk/payrollApi';
import { HrPanelHeading } from '../hrUi';
import '../../Operations/PayrollPage.css';

export default function OvertimePayoutDetails({ details, onSaved }) {
  const [form, setForm] = useState({ bank: '', bankAccountNumber: '', ifscCode: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    setForm({
      bank: details?.bank || '',
      bankAccountNumber: details?.bankAccountNumber || '',
      ifscCode: details?.ifscCode || '',
    });
  }, [details?.bank, details?.bankAccountNumber, details?.ifscCode]);

  const update = (field) => (event) => {
    setForm((current) => ({ ...current, [field]: event.target.value }));
  };

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await payrollApi.saveMyOvertimeBankDetails({
        bank: form.bank.trim(),
        bankAccountNumber: form.bankAccountNumber.trim(),
        ifscCode: form.ifscCode.trim().toUpperCase(),
      });
      setNotice('Payout bank details saved.');
      await onSaved();
    } catch (saveError) {
      setError(saveError.message || 'Could not save payout bank details.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="hr-overtime-settings">
      <HrPanelHeading title="Overtime payout bank details"
        description="Save your bank details before submitting an overtime request. Each request keeps a snapshot of these details." />
      <form className="hr-overtime-setting-form" onSubmit={save}>
        <label className="hr-field"><span>Bank name *</span>
          <input aria-label="Bank name" autoComplete="off" maxLength="100" required
            value={form.bank} onChange={update('bank')} />
        </label>
        <label className="hr-field"><span>Account number *</span>
          <input aria-label="Account number" autoComplete="off" inputMode="numeric"
            minLength="6" maxLength="20" pattern="[0-9]{6,20}" required
            value={form.bankAccountNumber} onChange={update('bankAccountNumber')} />
        </label>
        <label className="hr-field"><span>IFSC code *</span>
          <input aria-label="IFSC code" autoComplete="off" maxLength="11"
            pattern="[A-Za-z]{4}0[A-Za-z0-9]{6}" required
            value={form.ifscCode} onChange={update('ifscCode')} />
        </label>
        <button className="hr-button primary" type="submit" disabled={saving}>
          {saving ? 'Saving…' : 'Save payout bank details'}
        </button>
      </form>
      {error && <div className="hr-alert error" role="alert">{error}</div>}
      {notice && <div className="hr-alert success" role="status">{notice}</div>}
    </section>
  );
}
