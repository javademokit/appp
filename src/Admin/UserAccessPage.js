import { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw, Save, ShieldCheck, UserPlus, UserRound, UsersRound } from 'lucide-react';
import { apiFetch } from '../API/api';
import { api as payrollApi } from '../payrollDesk/payrollApi';
import { normalizeRoles, ROLES } from './roles';
import '../Operations/Operations.css';
import './UserAccessPage.css';

const ADMIN_ROLES = [ROLES.SUPER_ADMIN, ROLES.HOSPITAL_ADMIN, ROLES.CLINIC_ADMIN];
const ASSIGNABLE_ROLES = [
  ROLES.DOCTOR,
  ROLES.NURSE,
  ROLES.HEAD_NURSE,
  ROLES.RECEPTIONIST,
  ROLES.CRM_EXECUTIVE,
  ROLES.BILLING_EXECUTIVE,
  ROLES.FINANCE,
  ROLES.HR,
  ROLES.PHARMACIST,
  ROLES.LAB_TECHNICIAN,
  ...ADMIN_ROLES,
];

async function readResponse(response) {
  let result = {};
  if (typeof response.text === 'function') {
    const responseText = await response.text();
    if (responseText) {
      try {
        result = JSON.parse(responseText);
      } catch {
        result = { message: responseText };
      }
    }
  } else {
    result = await response.json().catch(() => ({}));
  }
  if (!response.ok) {
    const validationErrors = Array.isArray(result.errors)
      ? result.errors.map((entry) => entry.defaultMessage || entry.message || entry).filter(Boolean).join('; ')
      : '';
    const message = result.message || result.detail || validationErrors || result.error
      || `Request failed (${response.status})`;
    throw new Error(message);
  }
  return result;
}

export default function UserAccessPage() {
  const [users, setUsers] = useState([]);
  const [payrollEmployees, setPayrollEmployees] = useState([]);
  const [payrollEmployeesError, setPayrollEmployeesError] = useState('');
  const [nurses, setNurses] = useState([]);
  const [currentUser, setCurrentUser] = useState(null);
  const [draftRoles, setDraftRoles] = useState({});
  const [loading, setLoading] = useState(true);
  const [savingUser, setSavingUser] = useState('');
  const [creatingUser, setCreatingUser] = useState(false);
  const [accountType, setAccountType] = useState('staff');
  const [newStaff, setNewStaff] = useState({
    userId: '',
    emailId: '',
    mobileNo: '',
    password: '',
    payrollEmployeeCode: '',
    roles: [ROLES.CRM_EXECUTIVE],
  });
  const [newPatient, setNewPatient] = useState({
    patientName: '',
    patientAge: '',
    gender: '',
    patientAddress: '',
  });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const isSuperAdmin = useMemo(
    () => normalizeRoles(currentUser?.roles).includes(ROLES.SUPER_ADMIN),
    [currentUser],
  );

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [usersResult, meResult, nursesResult, payrollEmployeesResult] = await Promise.all([
        apiFetch('/users').then(readResponse),
        apiFetch('/users/me').then(readResponse),
        apiFetch('/nursing/nurses').then(readResponse),
        payrollApi.employees()
          .then((employees) => ({ employees }))
          .catch((employeeError) => ({ error: employeeError })),
      ]);
      if (!Array.isArray(usersResult) || !Array.isArray(nursesResult)) {
        throw new Error('Account or nurse list response is invalid');
      }
      setUsers(usersResult);
      setNurses(nursesResult);
      if (payrollEmployeesResult.error) {
        setPayrollEmployees([]);
        setPayrollEmployeesError(payrollEmployeesResult.error.message || 'Could not load Payroll Desk employees');
      } else if (Array.isArray(payrollEmployeesResult.employees)) {
        setPayrollEmployees(payrollEmployeesResult.employees);
        setPayrollEmployeesError('');
      } else {
        setPayrollEmployees([]);
        setPayrollEmployeesError('Payroll Desk returned an invalid employee list');
      }
      setCurrentUser(meResult);
      setDraftRoles(Object.fromEntries(
        usersResult.map((user) => [user.userId, normalizeRoles(user.roles)]),
      ));
    } catch (requestError) {
      setError(requestError.message || 'Could not load user access records');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const toggleRole = (userId, role) => {
    setDraftRoles((current) => {
      const selected = new Set(current[userId] || []);
      if (selected.has(role)) selected.delete(role);
      else selected.add(role);
      return { ...current, [userId]: [...selected] };
    });
  };

  const toggleNewStaffRole = (role) => {
    setNewStaff((current) => {
      const selectedRoles = new Set(current.roles);
      if (selectedRoles.has(role)) selectedRoles.delete(role);
      else selectedRoles.add(role);
      return { ...current, roles: [...selectedRoles] };
    });
  };

  const createStaffAccount = async (event) => {
    event.preventDefault();
    setError('');
    setSuccess('');
    if (accountType === 'staff' && !newStaff.roles.length) {
      setError('Select at least one staff role for the new account.');
      return;
    }

    setCreatingUser(true);
    try {
      if (accountType === 'patient') {
        const account = await readResponse(await apiFetch('/users/patients', {
          method: 'POST',
          body: JSON.stringify({
            userId: newStaff.userId,
            emailId: newStaff.emailId,
            mobileNo: newStaff.mobileNo,
            password: newStaff.password,
            ...newPatient,
          }),
        }));
        setSuccess(`Patient account ${account.userId} created. Share its initial password using your approved secure channel.`);
        setNewStaff({ userId: '', emailId: '', mobileNo: '', password: '', payrollEmployeeCode: '', roles: [ROLES.CRM_EXECUTIVE] });
        setNewPatient({ patientName: '', patientAge: '', gender: '', patientAddress: '' });
        await refresh();
        return;
      }
      const staffRequest = {
        userId: newStaff.userId,
        emailId: newStaff.emailId,
        mobileNo: newStaff.mobileNo,
        password: newStaff.password,
        roles: newStaff.roles,
      };
      if (newStaff.roles.includes(ROLES.DOCTOR)) {
        if (!newStaff.payrollEmployeeCode) {
          throw new Error('Select a doctor employee from Payroll Desk.');
        }
        staffRequest.payrollEmployeeCode = newStaff.payrollEmployeeCode;
      }
      const account = await readResponse(await apiFetch('/users/staff', {
        method: 'POST',
        body: JSON.stringify(staffRequest),
      }));
      setSuccess(`Staff account ${account.userId} created. Share its initial password using your approved secure channel.`);
      setNewStaff({
        userId: '',
        emailId: '',
        mobileNo: '',
        password: '',
        payrollEmployeeCode: '',
        roles: [ROLES.CRM_EXECUTIVE],
      });
      await refresh();
    } catch (requestError) {
      setError(requestError.message || 'Could not create staff account');
    } finally {
      setCreatingUser(false);
    }
  };

  const saveRoles = async (user) => {
    const roles = draftRoles[user.userId] || [];
    if (!roles.length) {
      setError('Select at least one role for each account.');
      return;
    }
    setSavingUser(user.userId);
    setError('');
    setSuccess('');
    try {
      const updated = await readResponse(await apiFetch(
        `/users/${encodeURIComponent(user.userId)}/roles`,
        { method: 'PUT', body: JSON.stringify({ roles }) },
      ));
      setUsers((current) => current.map((entry) => entry.userId === user.userId
        ? { ...entry, roles: updated.roles }
        : entry));
      setDraftRoles((current) => ({ ...current, [user.userId]: normalizeRoles(updated.roles) }));
      setSuccess(`Access roles updated for ${user.userId}. They must sign in again for the change to take effect.`);
    } catch (requestError) {
      setError(requestError.message || 'Could not update account roles');
    } finally {
      setSavingUser('');
    }
  };

  const assignPayrollDoctorEmployee = async (user, payrollEmployeeCode) => {
    setError('');
    setSuccess('');
    try {
      const updated = await readResponse(await apiFetch(
        `/users/${encodeURIComponent(user.userId)}/doctor-profile`,
        { method: 'PUT', body: JSON.stringify({ payrollEmployeeCode }) },
      ));
      setUsers((current) => current.map((entry) => entry.userId === user.userId
        ? {
          ...entry,
          doctorId: updated.doctorId || null,
          payrollEmployeeCode: updated.payrollEmployeeCode || null,
        }
        : entry));
      setSuccess(`Payroll doctor employee linked to ${user.userId}.`);
    } catch (requestError) {
      setError(requestError.message || 'Could not link Payroll Desk employee');
      await refresh();
    }
  };

  const mayEdit = (user) => {
    if (user.userId === currentUser?.username) return false;
    const userRoles = normalizeRoles(user.roles);
    return isSuperAdmin || !userRoles.some((role) => ADMIN_ROLES.includes(role));
  };

  const visibleRoles = isSuperAdmin
    ? ASSIGNABLE_ROLES
    : ASSIGNABLE_ROLES.filter((role) => !ADMIN_ROLES.includes(role));
  const patientCount = users.filter((user) => {
    const roles = normalizeRoles(user.roles);
    return roles.length === 0 || roles.includes(ROLES.PATIENT);
  }).length;
  const staffCount = users.length - patientCount;
  const payrollDoctorEmployees = payrollEmployees.filter((employee) =>
    ['doctor', 'md / consultant'].includes(String(employee.role || '').trim().toLowerCase()));

  return (
    <section className="workflow-page user-access-page" aria-labelledby="user-access-title" aria-busy={loading}>
      <header className="workflow-header user-access-header">
        <div className="user-access-heading">
          <p className="workflow-eyebrow">Account administration</p>
          <h1 id="user-access-title">User access &amp; roles</h1>
          <p>Manage accounts and assign the right portal access to each member of your care team.</p>
        </div>
        <button className="workflow-button subtle user-access-refresh" type="button" onClick={refresh} disabled={loading}>
          <RefreshCw size={15} /> Refresh
        </button>
      </header>

      <div className="user-access-summary" aria-label="Account summary">
        <article><span className="user-access-summary-icon total"><UserPlus size={17} /></span><div><strong>{users.length}</strong><small>Total accounts</small></div></article>
        <article><span className="user-access-summary-icon staff"><UsersRound size={17} /></span><div><strong>{staffCount}</strong><small>Staff accounts</small></div></article>
        <article><span className="user-access-summary-icon patients"><UserRound size={17} /></span><div><strong>{patientCount}</strong><small>Patient accounts</small></div></article>
      </div>

      <div className="workflow-alert warning user-access-guidance" role="note">
        <ShieldCheck size={18} />
        <span>Create patient or hospital staff accounts here. Share temporary passwords securely. Only a super administrator can grant administrator roles.</span>
      </div>
      {error && <div className="workflow-alert error" role="alert">{error}</div>}
      {success && <div className="workflow-alert success" role="status">{success}</div>}

      <form className="workflow-form-panel user-access-create" onSubmit={createStaffAccount}>
        <div className="workflow-panel-heading user-access-panel-heading">
          <div><span className="user-access-section-kicker">New account</span><h2>Create user manually</h2><p>Create a patient login or a hospital staff account with assigned access.</p></div>
        </div>
        <div className="workflow-form-grid">
          <label>Account type<select value={accountType} disabled={creatingUser}
            onChange={(event) => setAccountType(event.target.value)}>
            <option value="staff">Hospital staff</option>
            <option value="patient">Patient</option>
          </select></label>
          <label>User ID<input required autoComplete="username" value={newStaff.userId}
            onChange={(event) => setNewStaff({ ...newStaff, userId: event.target.value })} /></label>
          <label>Email<input required type="email" autoComplete="email" value={newStaff.emailId}
            onChange={(event) => setNewStaff({ ...newStaff, emailId: event.target.value })} /></label>
          <label>Mobile number<input type="tel" autoComplete="tel" value={newStaff.mobileNo}
            onChange={(event) => setNewStaff({ ...newStaff, mobileNo: event.target.value })} /></label>
          <label>Temporary password<input required type="password" autoComplete="new-password" minLength={12}
            value={newStaff.password} onChange={(event) => setNewStaff({ ...newStaff, password: event.target.value })} /></label>
          {accountType === 'patient' && <>
            <label>Patient full name<input required value={newPatient.patientName}
              onChange={(event) => setNewPatient({ ...newPatient, patientName: event.target.value })} /></label>
            <label>Age<input type="number" min="0" value={newPatient.patientAge}
              onChange={(event) => setNewPatient({ ...newPatient, patientAge: event.target.value })} /></label>
            <label>Gender<input value={newPatient.gender}
              onChange={(event) => setNewPatient({ ...newPatient, gender: event.target.value })} /></label>
            <label>Address<input value={newPatient.patientAddress}
              onChange={(event) => setNewPatient({ ...newPatient, patientAddress: event.target.value })} /></label>
          </>}
          {accountType === 'staff' && newStaff.roles.includes(ROLES.DOCTOR) && <>
            <label>Payroll doctor employee<select required
              value={newStaff.payrollEmployeeCode}
              onChange={(event) => setNewStaff({ ...newStaff, payrollEmployeeCode: event.target.value })}>
              <option value="">Select payroll doctor</option>
              {payrollDoctorEmployees.map((employee) => <option key={employee.id} value={employee.code}>
                {employee.code} · {employee.name}{employee.department ? ` · ${employee.department}` : ''}
              </option>)}
            </select>
            {payrollEmployeesError && <small className="user-access-data-error" role="alert">{payrollEmployeesError}</small>}
            {!payrollEmployeesError && !payrollDoctorEmployees.length && <small>No doctor employees found in Payroll Desk.</small>}
            </label>
          </>}
          {accountType === 'staff' && <div className="workflow-form-wide user-access-role-field">
            <p className="workflow-field-label">Staff roles <span>Select all that apply</span></p>
            <div className="user-role-options user-access-role-options">{visibleRoles.map((role) => (
              <label key={role}>
                <input type="checkbox" checked={newStaff.roles.includes(role)} disabled={creatingUser}
                  onChange={() => toggleNewStaffRole(role)} />
                {role.replaceAll('_', ' ')}
              </label>
            ))}</div>
          </div>}
        </div>
        <div className="workflow-form-actions">
          <button className="workflow-button primary" type="submit"
            disabled={creatingUser || (accountType === 'staff' && !newStaff.roles.length)}>
            <UserPlus size={14} /> {creatingUser ? 'Creating account…' : accountType === 'patient' ? 'Create patient account' : 'Create staff account'}
          </button>
        </div>
      </form>

      <section className="workflow-panel user-access-accounts">
        <div className="workflow-panel-heading user-access-panel-heading">
          <div><span className="user-access-section-kicker">Access control</span><h2>Registered accounts</h2><p>Review account roles and update portal access.</p></div>
          {!loading && <span className="user-access-account-count">{users.length} {users.length === 1 ? 'account' : 'accounts'}</span>}
        </div>
        {loading ? <div className="workflow-empty">Loading accounts…</div>
          : users.length === 0 ? <div className="workflow-empty">No accounts found.</div>
            : <div className="workflow-table-wrap user-access-table-wrap"><table className="workflow-table user-access-table">
              <thead><tr><th>Account</th><th>Staff ID</th><th>Current roles</th><th>Assign roles</th><th>Payroll doctor employee</th><th>Access</th><th>Action</th></tr></thead>
              <tbody>{users.map((user) => {
                const editable = mayEdit(user);
                const selected = draftRoles[user.userId] || [];
                const currentRoles = normalizeRoles(user.roles);
                const hasStaffRole = currentRoles.some((role) => role !== ROLES.PATIENT);
                return <tr key={user.id || user.userId}>
                  <td className="user-access-account-cell"><strong>{user.userId}</strong><small>{user.emailId || 'No email provided'}</small></td>
                  <td className="user-access-id-cell">{currentRoles.includes(ROLES.DOCTOR)
                    ? user.payrollEmployeeCode || '—'
                    : currentRoles.some((role) => [ROLES.NURSE, ROLES.HEAD_NURSE].includes(role))
                      ? nurses.find((nurse) => nurse.id === user.id)?.profile?.employeeId || '—'
                      : user.employeeCode || '—'}</td>
                  <td><div className="user-access-current-roles">{(currentRoles.length ? currentRoles : [ROLES.PATIENT]).map((role) => (
                    <span className={`user-access-role-badge ${ADMIN_ROLES.includes(role) ? 'admin' : ''}`} key={role}>{role.replaceAll('_', ' ')}</span>
                  ))}</div></td>
                  <td><div className="user-role-options user-access-role-options">{visibleRoles.map((role) => (
                    <label key={role}>
                      <input type="checkbox" checked={selected.includes(role)} disabled={!editable || savingUser !== ''}
                        onChange={() => toggleRole(user.userId, role)} />
                      {role.replaceAll('_', ' ')}
                    </label>
                  ))}</div></td>
                  <td>{hasStaffRole
                    ? <select aria-label={`Payroll doctor employee for ${user.userId}`}
                      value={user.payrollEmployeeCode || ''} disabled={!editable}
                      onChange={(event) => assignPayrollDoctorEmployee(user, event.target.value)}>
                      <option value="">Select payroll doctor</option>
                      {payrollDoctorEmployees.map((employee) => <option key={employee.id} value={employee.code}>
                        {employee.code} · {employee.name}{employee.department ? ` · ${employee.department}` : ''}
                      </option>)}
                    </select>
                    : '—'}</td>
                  <td><span className={`user-access-status ${user.active === false ? 'inactive' : 'active'}`}>{user.active === false ? 'Inactive' : 'Active'}</span></td>
                  <td><button className="workflow-button primary user-access-save" type="button" disabled={!editable || savingUser !== ''}
                    onClick={() => saveRoles(user)} title={!editable ? 'This account cannot be managed by your role' : undefined}>
                    <Save size={14} /> {savingUser === user.userId ? 'Saving…' : 'Save'}
                  </button></td>
                </tr>;
              })}</tbody>
            </table></div>}
      </section>
    </section>
  );
}
