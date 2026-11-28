import { useCallback, useEffect, useState } from 'react';
import { CalendarDays, Clock3, Plus, RefreshCw, Trash2, Users } from 'lucide-react';
import { api as payrollApi } from '../payrollDesk/payrollApi';
import './Operations.css';

const today = (() => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
})();
const initialForm = { staffId: '', staffName: '', staffRole: '', department: '', shiftDate: today, startTime: '08:00', endTime: '16:00', notes: '' };

export default function StaffShiftsPage() {
  const [shifts, setShifts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [dateFilter, setDateFilter] = useState(today);
  const [form, setForm] = useState(initialForm);
  const [employees, setEmployees] = useState([]);
  const [employeeTypes, setEmployeeTypes] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [optionsLoading, setOptionsLoading] = useState(true);
  const selectedEmployeeType = employeeTypes.find((type) => type.name === form.staffRole);
  const isNurseRole = selectedEmployeeType?.code?.toUpperCase() === 'NURSE'
    || String(form.staffRole).toLowerCase() === 'nurse';
  const staffOptions = employees.filter((employee) =>
    String(employee.role || '').toLowerCase() === String(form.staffRole).toLowerCase());
  const nursesLoading = optionsLoading;

  const refresh = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const month = dateFilter.slice(0, 7);
      setShifts((await payrollApi.shiftAttendance(month)).map((shift) => ({
        ...shift,
        id: shift.shiftId,
        staffId: shift.employeeCode,
        staffName: shift.employeeName,
        staffRole: shift.employeeRole,
        shiftDate: shift.workDate,
        startTime: shift.scheduledStart,
        endTime: shift.scheduledEnd,
        status: shift.shiftStatus,
      })));
    }
    catch (requestError) { setError(requestError.message || 'Could not load staff shifts'); }
    finally { setLoading(false); }
  }, [dateFilter]);
  useEffect(() => { refresh(); }, [refresh]);

  useEffect(() => {
    let active = true;
    setOptionsLoading(true);
    payrollApi.employees().then((employeeData) => {
      if (!active) return;
      const activeEmployees = employeeData.filter((employee) => employee.code && employee.role);
      const activeTypes = [...new Set(activeEmployees.map((employee) => employee.role))]
        .sort((first, second) => first.localeCompare(second))
        .map((role) => ({ code: role.toUpperCase(), name: role }));
      const activeDepartments = [...new Set(activeEmployees.map((employee) => employee.department).filter(Boolean))]
        .sort((first, second) => first.localeCompare(second));
      setEmployees(activeEmployees);
      setEmployeeTypes(activeTypes);
      setDepartments(activeDepartments);
      setForm((current) => ({
        ...current,
        staffRole: activeTypes.some((type) => type.name === current.staffRole)
          ? current.staffRole : activeTypes.find((type) => type.code === 'NURSE')?.name || activeTypes[0]?.name || '',
        department: activeDepartments.includes(current.department)
          ? current.department : activeDepartments[0] || '',
      }));
    }).catch((requestError) => {
      if (active) setError(requestError.message || 'Could not load Payroll employees');
    }).finally(() => {
      if (active) setOptionsLoading(false);
    });
    return () => { active = false; };
  }, []);

  const saveShift = async (event) => {
    event.preventDefault(); setError(''); setSuccess(''); setBusy(true);
    try {
      await payrollApi.createShiftAttendance(form);
      setForm(initialForm); setShowForm(false); setSuccess('Staff shift scheduled.'); await refresh();
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(false); }
  };

  const updateStatus = async (shift, status) => {
    setBusy(true); setError(''); setSuccess('');
    try {
      if (status !== 'CANCELLED') throw new Error('Unsupported shift status update');
      await payrollApi.cancelShiftAttendance(shift.id);
      setSuccess('Shift status updated.'); await refresh();
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(false); }
  };

  const recordAttendance = async (shift, action) => {
    setBusy(true); setError(''); setSuccess('');
    try {
      const result = await payrollApi.updateShiftAttendance(shift.id, action);
      setSuccess(`${result.staffName} ${action === 'check-in' ? 'checked in' : 'checked out'} successfully.`);
      await refresh();
    } catch (requestError) { setError(requestError.message || 'Could not record doctor attendance'); }
    finally { setBusy(false); }
  };

  const filteredShifts = shifts.filter((shift) => !dateFilter || shift.shiftDate === dateFilter);
  const todayCoverage = shifts.filter((shift) => shift.shiftDate === today && shift.status !== 'CANCELLED').length;
  const departmentsToday = new Set(shifts.filter((shift) => shift.shiftDate === today).map((shift) => shift.department)).size;
  const roleCounts = employeeTypes.map((type) => ({
    role: type.name,
    count: filteredShifts.filter((shift) => shift.staffRole === type.name).length,
  }));

  return (
    <section className="workflow-page" aria-labelledby="staff-shifts-title">
      <header className="workflow-header">
        <div><p className="workflow-eyebrow">People operations</p><h1 id="staff-shifts-title">Staff &amp; shift management</h1><p>Schedule and track shifts for employees in Payroll.</p></div>
        <button className="workflow-button primary" type="button" onClick={() => { setError(''); setShowForm((shown) => !shown); }}><Plus size={16} /> Schedule shift</button>
      </header>

      {error && <div className="workflow-alert error" role="alert">{error}</div>}
      {success && <div className="workflow-alert success" role="status">{success}</div>}

      <div className="workflow-kpis">
        <article><span>Shifts today</span><strong>{todayCoverage}</strong><CalendarDays size={18} /></article>
        <article><span>Departments covered today</span><strong>{departmentsToday}</strong><Users size={18} /></article>
        {roleCounts.map(({ role, count }) => <article key={role}><span>{role} shifts · selected date</span><strong>{count}</strong><Clock3 size={18} /></article>)}
      </div>

      {showForm && <form className="workflow-form-panel" onSubmit={saveShift}>
        <div className="workflow-panel-heading"><div><h2>Schedule staff shift</h2><p>Shift schedules are stored with Payroll employee records.</p></div><button className="workflow-button subtle" type="button" onClick={() => setShowForm(false)}>Cancel</button></div>
        <div className="workflow-form-grid">
          <label>{isNurseRole ? 'Nurse' : 'Employee'}<select required value={form.staffId} disabled={nursesLoading} onChange={(event) => {
              const nurse = staffOptions.find((entry) => entry.code === event.target.value);
              setForm({
                ...form,
                staffId: nurse?.code || '',
                staffName: nurse?.name || '',
                department: nurse?.department || '',
              });
            }}>
              <option value="">{nursesLoading ? 'Loading Payroll employees…' : staffOptions.length ? 'Select an employee' : 'No Payroll employees found for this role'}</option>
              {staffOptions.map((employee) => <option key={employee.code} value={employee.code}>
                {employee.code} · {employee.name}
              </option>)}
            </select></label>
          <label>Staff name<input required readOnly value={form.staffName} /></label>
          <label>Role<select required value={form.staffRole} disabled={optionsLoading || !employeeTypes.length} onChange={(event) => {
            setForm({ ...form, staffRole: event.target.value, staffId: '', staffName: '' });
          }}><option value="">{optionsLoading ? 'Loading roles…' : 'Select role'}</option>
            {employeeTypes.map((type) => <option key={type.code} value={type.name}>{type.name}</option>)}
          </select></label>
          {isNurseRole
            ? <label>Department<input required readOnly value={form.department} /></label>
            : <label>Department<select required value={form.department} disabled={optionsLoading || !departments.length}
              onChange={(event) => setForm({ ...form, department: event.target.value })}>
              <option value="">{optionsLoading ? 'Loading departments…' : 'Select department'}</option>
              {departments.map((department) => <option key={department} value={department}>{department}</option>)}
            </select></label>}
          <label>Shift date<input required type="date" value={form.shiftDate} onChange={(e) => setForm({ ...form, shiftDate: e.target.value })} /></label>
          <label>Start time<input required type="time" value={form.startTime} onChange={(e) => setForm({ ...form, startTime: e.target.value })} /></label>
          <label>End time<input required type="time" value={form.endTime} onChange={(e) => setForm({ ...form, endTime: e.target.value })} /></label>
          <label className="workflow-form-wide">Handover notes<textarea rows="2" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></label>
        </div>
        <div className="workflow-form-actions"><button className="workflow-button primary" disabled={busy} type="submit">Save shift</button></div>
      </form>}

      <section className="workflow-panel">
        <div className="workflow-panel-heading"><div><h2>Shift roster</h2><p>{filteredShifts.length} shifts scheduled</p></div><div className="workflow-toolbar-actions"><label className="workflow-date-filter">Date<input type="date" value={dateFilter} onChange={(e) => setDateFilter(e.target.value)} /></label><button className="workflow-button subtle" type="button" onClick={refresh}><RefreshCw size={15} /> Refresh</button></div></div>
        {loading ? <div className="workflow-empty">Loading shifts…</div> : !filteredShifts.length ? <div className="workflow-empty">No shifts scheduled for this date.</div> : <div className="workflow-table-wrap"><table className="workflow-table"><thead><tr><th>Staff member</th><th>Role / department</th><th>Date</th><th>Shift hours</th><th>Attendance</th><th>Check-in / out</th><th>Action</th></tr></thead><tbody>{filteredShifts.map((shift) => <tr key={shift.id}><td><strong>{shift.staffName}</strong><small>{shift.staffId}</small></td><td>{shift.staffRole}<small>{shift.department}</small></td><td>{shift.shiftDate}</td><td>{shift.startTime}–{shift.endTime}</td><td><span className={`workflow-status ${shift.status === 'ON_DUTY' ? 'ready' : shift.status === 'COMPLETED' ? 'neutral' : shift.status === 'CANCELLED' ? 'critical' : 'warning'}`}>{shift.status.replace('_', ' ')}</span></td><td><small>In: {shift.checkInAt ? new Date(shift.checkInAt).toLocaleTimeString() : '—'}</small><small>Out: {shift.checkOutAt ? new Date(shift.checkOutAt).toLocaleTimeString() : '—'}</small></td><td className="attendance-actions">{shift.staffRole.toLowerCase() === 'doctor' && shift.shiftDate === today && shift.status === 'SCHEDULED' && <button className="workflow-button subtle" type="button" disabled={busy} onClick={() => recordAttendance(shift, 'check-in')}>Check in</button>}{shift.staffRole.toLowerCase() === 'doctor' && shift.shiftDate === today && shift.status === 'ON_DUTY' && <button className="workflow-button subtle" type="button" disabled={busy} onClick={() => recordAttendance(shift, 'check-out')}>Check out</button>}{shift.status === 'SCHEDULED' && <button type="button" className="workflow-icon-button" aria-label={`Cancel shift for ${shift.staffName}`} title="Cancel shift" disabled={busy} onClick={() => updateStatus(shift, 'CANCELLED')}><Trash2 size={15} /></button>}</td></tr>)}</tbody></table></div>}
      </section>
    </section>
  );
}
