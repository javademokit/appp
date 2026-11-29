import { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw, Search, UserRound } from 'lucide-react';
import { apiFetch } from '../API/api';
import '../Operations/Operations.css';
import './Patients.css';

export default function Patients() {
  const [patients, setPatients] = useState([]);
  const [nurses, setNurses] = useState([]);
  const [wards, setWards] = useState([]);
  const [nurseSelections, setNurseSelections] = useState({});
  const [canAssignNurse, setCanAssignNurse] = useState(false);
  const [canRegisterPatient, setCanRegisterPatient] = useState(false);
  const [bedPreference, setBedPreference] = useState({ acType: '', category: '' });
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [assigningPatientId, setAssigningPatientId] = useState('');
  const [showAdmissionForm, setShowAdmissionForm] = useState(false);
  const [admissionForm, setAdmissionForm] = useState({ patientId: '', wardId: '', roomId: '', bedId: '' });
  const [showRegistrationForm, setShowRegistrationForm] = useState(false);
  const [registrationForm, setRegistrationForm] = useState({
    patientName: '', patientAge: '', dateOfBirth: '', gender: '', patientEmailId: '',
    patientmobileNo: '', patientAddress: '',
  });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    setSuccess('');
    try {
      const [patientResponse, nurseResponse, wardResponse, userResponse] = await Promise.all([
        apiFetch('/patients'),
        apiFetch('/nursing/nurses'),
        apiFetch('/nursing/wards'),
        apiFetch('/users/me'),
      ]);
      const [patientData, nurseData, wardData, userData] = await Promise.all([
        patientResponse.json().catch(() => ({})),
        nurseResponse.json().catch(() => ({})),
        wardResponse.json().catch(() => ({})),
        userResponse.json().catch(() => ({})),
      ]);
      if (!patientResponse.ok) {
        const serverMessage = patientData.message || patientData.detail || patientData.title;
        if (patientResponse.status === 401) {
          throw new Error('Your session has expired or you are not signed in. Sign in again to load patient records.');
        }
        if (patientResponse.status === 403) {
          throw new Error('Your account does not have permission to view patient records. Contact an administrator if you need access.');
        }
        throw new Error(serverMessage || `Could not load patient records (${patientResponse.status}).`);
      }
      if (!Array.isArray(patientData)) throw new Error('Patient service returned an invalid patient list');

      const sortedPatients = [...patientData].sort((first, second) =>
        String(first.patientName || '').localeCompare(String(second.patientName || ''), undefined, { sensitivity: 'base' })
      );
      setPatients(sortedPatients);
      setNurses(nurseResponse.ok && Array.isArray(nurseData)
        ? nurseData.filter((nurse) => nurse.profileComplete && nurse.status === 'ACTIVE')
        : []);
      setWards(wardResponse.ok && Array.isArray(wardData) ? wardData : []);
      const roles = userResponse.ok && Array.isArray(userData.roles)
        ? userData.roles.map((role) => String(role).trim().toUpperCase().replace(/^ROLE_/, ''))
        : [];
      setCanAssignNurse(roles.some((role) => (
        ['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'CLINIC_ADMIN', 'CRM_EXECUTIVE'].includes(role)
      )));
      setCanRegisterPatient(roles.some((role) => (
        ['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'CLINIC_ADMIN', 'RECEPTIONIST', 'CRM_EXECUTIVE'].includes(role)
      )));
      setNurseSelections(Object.fromEntries(
        sortedPatients.map((patient) => [patient.patientId, patient.patientNurseId || '']),
      ));
      const unavailableSupportingData = [
        !nurseResponse.ok && 'nurse options',
        !wardResponse.ok && 'ward and bed details',
        !userResponse.ok && 'nurse assignment permissions',
      ].filter(Boolean);
      if (unavailableSupportingData.length) {
        setSuccess(`Patient records loaded. Some supporting data is unavailable: ${unavailableSupportingData.join(', ')}.`);
      }
    } catch (requestError) {
      setError(requestError.message || 'Could not load patient records');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const submitRegistration = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      const response = await apiFetch('/patients', {
        method: 'POST',
        body: JSON.stringify({
          ...registrationForm,
          patientAge: registrationForm.patientAge,
          dateOfBirth: registrationForm.dateOfBirth || null,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const validationErrors = Array.isArray(data.errors)
          ? data.errors.map((entry) => entry.defaultMessage || entry.message || entry).filter(Boolean).join('; ')
          : '';
        throw new Error(data.message || data.detail || data.title || validationErrors
          || `Could not register patient (${response.status})`);
      }
      setRegistrationForm({
        patientName: '', patientAge: '', dateOfBirth: '', gender: '', patientEmailId: '',
        patientmobileNo: '', patientAddress: '',
      });
      setShowRegistrationForm(false);
      await refresh();
      setSuccess(`${data.patientName} registered with Patient ID ${data.patientId}.`);
    } catch (requestError) {
      setError(requestError.message || 'Could not register patient');
    } finally {
      setBusy(false);
    }
  };

  const submitAdmission = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      const response = await apiFetch(`/patients/${encodeURIComponent(admissionForm.patientId)}/admission`, {
        method: 'POST',
        body: JSON.stringify({ wardId: admissionForm.wardId, bedId: admissionForm.bedId }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || 'Could not admit patient');
      setAdmissionForm({ patientId: '', wardId: '', roomId: '', bedId: '' });
      setShowAdmissionForm(false);
      setSuccess(data.patientNurseId
        ? `${data.patientName} admitted under Patient ID ${data.patientId} and assigned to ${data.patientNurseassign}.`
        : `${data.patientName} admitted under Patient ID ${data.patientId}, but no nurse is on duty with capacity. Assign a nurse from Nursing & Ward Management.`);
      await refresh();
    } catch (requestError) {
      setError(requestError.message || 'Could not admit patient');
    } finally {
      setBusy(false);
    }
  };

  const addToBedWaitingList = async () => {
    if (!admissionForm.patientId || !admissionForm.wardId) {
      setError('Choose a patient and preferred ward before adding to the waiting list.');
      return;
    }
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      const response = await apiFetch('/nursing/bed-waiting-list', {
        method: 'POST',
        body: JSON.stringify({
          patientId: admissionForm.patientId,
          wardId: admissionForm.wardId,
          preferredAcType: bedPreference.acType || null,
          preferredCategory: bedPreference.category || null,
          priority: 'NORMAL',
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || data.detail || 'Could not add patient to the bed waiting list');
      setSuccess(`${data.patientName || 'Patient'} added to the bed waiting list for ${wards.find((ward) => ward.id === data.wardId)?.name || 'the selected ward'}.`);
      setShowAdmissionForm(false);
      setAdmissionForm({ patientId: '', wardId: '', roomId: '', bedId: '' });
      await refresh();
    } catch (requestError) {
      setError(requestError.message || 'Could not add patient to the bed waiting list');
    } finally {
      setBusy(false);
    }
  };

  const assignNurse = async (patient) => {
    const nurseId = nurseSelections[patient.patientId] || '';
    if (!nurseId) {
      setError('Select a nurse before assigning them to this patient.');
      return;
    }
    setAssigningPatientId(patient.patientId);
    setError('');
    setSuccess('');
    try {
      const response = await apiFetch(`/nursing/patients/${encodeURIComponent(patient.patientId)}/nurse`, {
        method: 'PUT',
        body: JSON.stringify({ nurseId }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.message || data.detail || data.title
          || `Could not assign nurse (${response.status})`);
      }
      setPatients((current) => current.map((entry) => (
        entry.patientId === data.patientId ? data : entry
      )));
      setNurseSelections((current) => ({ ...current, [data.patientId]: data.patientNurseId }));
      setSuccess(`${data.patientNurseassign} assigned to ${data.patientName} (${data.patientId}).`);
    } catch (requestError) {
      setError(requestError.message || 'Could not assign nurse');
    } finally {
      setAssigningPatientId('');
    }
  };

  const normalizedSearch = search.trim().toLocaleLowerCase();
  const filteredPatients = useMemo(() => patients.filter((patient) =>
    `${patient.patientId || ''} ${patient.patientName || ''} ${patient.patientmobileNo || ''} ${patient.patientEmailId || ''}`
      .toLocaleLowerCase().includes(normalizedSearch)
  ), [patients, normalizedSearch]);
  const admissionCandidates = useMemo(() => patients.filter((patient) =>
    !patient.patientAdmitdate || patient.patientDischargedate
  ), [patients]);
  const matchingAdmissionBeds = useMemo(() => (wards.find((ward) => ward.id === admissionForm.wardId)?.beds || [])
    .filter((bed) => bed.status === 'VACANT' && (!bed.room?.status || bed.room.status === 'ACTIVE'))
    .filter((bed) => !bedPreference.acType || bed.room?.acType === bedPreference.acType)
    .filter((bed) => {
      const patient = patients.find((entry) => entry.patientId === admissionForm.patientId);
      const rawGender = String(patient?.gender || '').toUpperCase();
      const gender = ['M', 'MALE'].includes(rawGender) ? 'MALE' : ['F', 'FEMALE'].includes(rawGender) ? 'FEMALE' : rawGender;
      return !bed.room?.genderRestriction || bed.room.genderRestriction === 'ANY'
        || bed.room.genderRestriction === gender;
    }), [wards, admissionForm.wardId, admissionForm.patientId, bedPreference.acType, patients]);
  const roomTypeOptions = useMemo(() => [...new Set(matchingAdmissionBeds
    .map((bed) => bed.room?.category)
    .filter(Boolean))].sort((first, second) => first.localeCompare(second)), [matchingAdmissionBeds]);
  const availableAdmissionBeds = useMemo(() => matchingAdmissionBeds.filter((bed) => !bedPreference.category
    || String(bed.room?.category || '').toLowerCase() === bedPreference.category.toLowerCase()),
  [matchingAdmissionBeds, bedPreference.category]);
  const availableAdmissionRooms = useMemo(() => {
    const rooms = new Map();
    availableAdmissionBeds.forEach((bed) => {
      const roomId = bed.room?.id || bed.roomId || '__unassigned__';
      if (!rooms.has(roomId)) {
        rooms.set(roomId, {
          id: roomId,
          roomNumber: bed.room?.roomNumber || '',
          category: bed.room?.category || '',
          acType: bed.room?.acType || '',
          beds: 0,
        });
      }
      rooms.get(roomId).beds += 1;
    });
    return [...rooms.values()];
  }, [availableAdmissionBeds]);
  const selectedRoomBeds = useMemo(() => availableAdmissionBeds.filter((bed) => (
    (bed.room?.id || bed.roomId || '__unassigned__') === admissionForm.roomId
  )), [availableAdmissionBeds, admissionForm.roomId]);

  return (
    <section className="workflow-page" aria-labelledby="patients-title">
      <header className="workflow-header">
        <div>
          <p className="workflow-eyebrow">Patient records</p>
          <h1 id="patients-title">Patients</h1>
          <p>Register patients here before booking appointments. Each patient receives one permanent Patient ID.</p>
        </div>
        <div className="workflow-toolbar-actions">
          <button className="workflow-button subtle" type="button" onClick={refresh} disabled={loading}>
            <RefreshCw size={15} /> Refresh
          </button>
          {canRegisterPatient && <button className="workflow-button primary" type="button" onClick={() => setShowRegistrationForm((shown) => !shown)}>
            Add patient
          </button>}
          <button className="workflow-button primary" type="button" onClick={() => setShowAdmissionForm((shown) => !shown)}>
            Admit existing patient
          </button>
        </div>
      </header>

      {error && <div className="workflow-alert error" role="alert">{error}</div>}
      {success && <div className="workflow-alert success" role="status">{success}</div>}

      {showRegistrationForm && canRegisterPatient && <form className="workflow-form-panel" onSubmit={submitRegistration}>
        <div className="workflow-panel-heading"><div><h2>Register patient</h2><p>Hospital staff create patient records; entering an email links an existing patient account to this record.</p></div><button className="workflow-button subtle" type="button" onClick={() => setShowRegistrationForm(false)}>Cancel</button></div>
        <div className="workflow-form-grid">
          <label>Patient name<input required maxLength="150" value={registrationForm.patientName}
            onChange={(event) => setRegistrationForm({ ...registrationForm, patientName: event.target.value })} /></label>
          <label>Mobile number<input required type="tel" maxLength="30" autoComplete="tel" value={registrationForm.patientmobileNo}
            onChange={(event) => setRegistrationForm({ ...registrationForm, patientmobileNo: event.target.value })} /></label>
          <label>Email (optional)<input type="email" maxLength="254" autoComplete="email" value={registrationForm.patientEmailId}
            onChange={(event) => setRegistrationForm({ ...registrationForm, patientEmailId: event.target.value })} /></label>
          <label>Age<input type="number" min="0" max="150" step="1" value={registrationForm.patientAge}
            onChange={(event) => setRegistrationForm({ ...registrationForm, patientAge: event.target.value })} /></label>
          <label>Date of birth<input type="date" max={new Date().toISOString().slice(0, 10)}
            value={registrationForm.dateOfBirth}
            onChange={(event) => setRegistrationForm({ ...registrationForm, dateOfBirth: event.target.value })} /></label>
          <label>Gender<select value={registrationForm.gender}
            onChange={(event) => setRegistrationForm({ ...registrationForm, gender: event.target.value })}>
            <option value="">Select gender</option><option value="Female">Female</option>
            <option value="Male">Male</option><option value="Other">Other</option>
          </select></label>
          <label className="workflow-form-wide">Address<textarea rows="2" maxLength="500" value={registrationForm.patientAddress}
            onChange={(event) => setRegistrationForm({ ...registrationForm, patientAddress: event.target.value })} /></label>
        </div>
        <div className="workflow-form-actions">
          <button className="workflow-button primary" type="submit" disabled={busy}>
            {busy ? 'Registering…' : 'Register patient'}
          </button>
        </div>
      </form>}

      {showAdmissionForm && <form className="workflow-form-panel" onSubmit={submitAdmission}>
        <div className="workflow-panel-heading"><div><h2>Admit patient</h2><p>Admission attaches to an existing patient record and preserves their Patient ID.</p></div><button className="workflow-button subtle" type="button" onClick={() => setShowAdmissionForm(false)}>Cancel</button></div>
        <div className="workflow-form-grid">
          <label>Patient<select required value={admissionForm.patientId} onChange={(event) => setAdmissionForm({ ...admissionForm, patientId: event.target.value, roomId: '', bedId: '' })}><option value="">Select a patient</option>{admissionCandidates.map((patient) => <option key={patient.patientId} value={patient.patientId}>{patient.patientName || 'Name unavailable'} — {patient.patientId || 'ID unavailable'}</option>)}</select>
            <small>{admissionCandidates.length} eligible patient{admissionCandidates.length === 1 ? '' : 's'} · currently admitted patients are excluded</small>
          </label>
          <label>Ward / unit<select required value={admissionForm.wardId} onChange={(event) => {
            setAdmissionForm({ ...admissionForm, wardId: event.target.value, roomId: '', bedId: '' });
            setBedPreference({ acType: '', category: '' });
          }}>
            <option value="">Select ward</option>{wards.map((ward) => <option key={ward.id} value={ward.id}>{ward.name} · {ward.type}</option>)}
          </select></label>
          <label>Preferred AC type<select value={bedPreference.acType} onChange={(event) => {
            setBedPreference({ ...bedPreference, acType: event.target.value });
            setAdmissionForm((current) => ({ ...current, roomId: '', bedId: '' }));
          }}><option value="">Any AC type</option><option value="AC">AC</option><option value="NON_AC">Non-AC</option></select></label>
          <label>Room type<select value={bedPreference.category} onChange={(event) => {
            setBedPreference({ ...bedPreference, category: event.target.value });
            setAdmissionForm((current) => ({ ...current, roomId: '', bedId: '' }));
          }} disabled={!admissionForm.wardId}>
            <option value="">Any room type</option>{roomTypeOptions.map((category) => <option key={category} value={category}>{category}</option>)}
          </select></label>
          <label>Available room<select required value={admissionForm.roomId} onChange={(event) => setAdmissionForm({ ...admissionForm, roomId: event.target.value, bedId: '' })} disabled={!admissionForm.wardId}>
            <option value="">{availableAdmissionRooms.length ? 'Select matching vacant room' : 'No matching vacant rooms'}</option>
            {availableAdmissionRooms.map((room) => <option key={room.id} value={room.id}>
              {room.roomNumber ? `Room ${room.roomNumber}` : 'Beds without a room'}{room.category ? ` · ${room.category}` : ''}{room.acType === 'AC' ? ' · AC' : room.acType === 'NON_AC' ? ' · Non-AC' : ''} · {room.beds} available
            </option>)}
          </select></label>
          <label>Available bed<select required value={admissionForm.bedId} onChange={(event) => setAdmissionForm({ ...admissionForm, bedId: event.target.value })} disabled={!admissionForm.roomId}>
            <option value="">{selectedRoomBeds.length ? 'Select a vacant bed' : 'Select a room first'}</option>{selectedRoomBeds.map((bed) => <option key={bed.id} value={bed.id}>
              {bed.bedNumber}{bed.room?.roomNumber ? ` · Room ${bed.room.roomNumber}` : ''}{bed.room?.category ? ` · ${bed.room.category}` : ''}{bed.room?.acType === 'AC' ? ' · AC' : bed.room?.acType === 'NON_AC' ? ' · Non-AC' : ''}
            </option>)}
          </select></label>
        </div>
        {!wards.length && <p className="workflow-alert error">Create a ward and vacant beds in Nursing &amp; Ward Management before admitting patients.</p>}
        <div className="workflow-form-actions">
          <button className="workflow-button primary" type="submit" disabled={busy || !admissionForm.patientId || !admissionForm.wardId || !admissionForm.bedId}>{busy ? 'Admitting…' : 'Admit patient'}</button>
          {admissionForm.patientId && admissionForm.wardId && !availableAdmissionBeds.length
            && <button className="workflow-button subtle" type="button" disabled={busy} onClick={addToBedWaitingList}>Add to waiting list</button>}
        </div>
      </form>}

      <section className="workflow-panel">
        <div className="workflow-panel-heading">
          <div><h2>Patient directory</h2><p>Showing {filteredPatients.length} of {patients.length} patient records</p></div>
          <label className="workflow-search">
            <Search size={15} aria-hidden="true" />
            <input aria-label="Search patients" placeholder="Search name, ID, phone, or email" value={search} onChange={(event) => setSearch(event.target.value)} />
          </label>
        </div>
        {loading ? <div className="workflow-empty">Loading patient records…</div>
          : !filteredPatients.length ? <div className="workflow-empty"><UserRound size={18} /> No patient records match this search.</div>
            : <div className="workflow-table-wrap"><table className="workflow-table">
              <thead><tr><th>Patient</th><th>Contact</th><th>Admission</th><th>Ward / status</th><th>Nurse assignment</th></tr></thead>
              <tbody>{filteredPatients.map((patient) => (
                <tr key={patient.id || patient.patientId}>
                  <td><strong>{patient.patientName || 'Name unavailable'}</strong><small>Patient ID: {patient.patientId || 'ID unavailable'}</small><small>{[patient.patientAge && `${patient.patientAge} years`, patient.gender].filter(Boolean).join(' · ') || 'Demographics not recorded'}</small></td>
                  <td><strong>{patient.patientmobileNo || '—'}</strong><small>{patient.patientEmailId || '—'}</small></td>
                  <td>{patient.patientAdmitdate || 'Outpatient'}{patient.patientDischargedate && <small>Discharged {patient.patientDischargedate}</small>}</td>
                  <td>{patient.patientAdmitdate && !patient.patientDischargedate ? <>
                    {patient.patientWardnum || 'Ward not assigned'}
                    {patient.patientBedId && <small>{(() => {
                      const currentBed = wards.find((ward) => ward.id === patient.patientWardId)?.beds?.find((bed) => bed.id === patient.patientBedId);
                      return [currentBed?.room?.roomNumber && `Room ${currentBed.room.roomNumber}`, currentBed?.bedNumber || patient.patientBedId].filter(Boolean).join(' · ');
                    })()}</small>}
                  </> : patient.patientDischargedate ? 'Discharged' : 'Not admitted'}</td>
                  <td>{patient.patientAdmitdate && !patient.patientDischargedate ? <div className="patient-nurse-assignment">
                    {patient.patientNurseassign && <small>Assigned: {patient.patientNurseassign}</small>}
                    {canAssignNurse && <div className="patient-nurse-assignment-actions"><select
                      aria-label={`Nurse for ${patient.patientName}`}
                      value={nurseSelections[patient.patientId] || ''}
                      onChange={(event) => setNurseSelections((current) => ({
                        ...current,
                        [patient.patientId]: event.target.value,
                      }))}
                      disabled={!nurses.length || assigningPatientId === patient.patientId}
                    >
                      <option value="">Select nurse</option>
                      {nurses.map((nurse) => <option key={nurse.id} value={nurse.id}>
                        {nurse.name}
                      </option>)}
                    </select>
                    <button
                      className="workflow-button primary"
                      type="button"
                      disabled={!nurses.length || !nurseSelections[patient.patientId] || assigningPatientId === patient.patientId}
                      onClick={() => assignNurse(patient)}
                    >
                      {assigningPatientId === patient.patientId ? 'Assigning…' : patient.patientNurseId ? 'Update nurse' : 'Assign nurse'}
                    </button>
                    {!nurses.length && <small>No active nurse accounts found.</small>}</div>}
                    {!canAssignNurse && !patient.patientNurseassign && <span>Not assigned</span>}
                  </div> : <span>Admit patient to assign a nurse</span>}</td>
                </tr>
              ))}</tbody>
            </table></div>}
      </section>
    </section>
  );
}
