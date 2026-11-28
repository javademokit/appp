import { useCallback, useEffect, useState } from "react";
import { api as payrollApi } from "../payrollDesk/payrollApi";

const localDate = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

function hoursWorked(shift) {
  if (!shift.checkInAt) return "—";
  if (!shift.checkOutAt) return "In progress";
  const minutes = Math.floor((new Date(shift.checkOutAt) - new Date(shift.checkInAt)) / 60000);
  if (minutes < 0) return "—";
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

export default function DoctorAttendanceLeave({
  shifts, shiftsLoading = false, attendanceBusy, onRecordShiftAttendance, attendanceError, attendanceSuccess,
}) {
  const [requests, setRequests] = useState([]);
  const [loadingRequests, setLoadingRequests] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [leaveError, setLeaveError] = useState("");
  const [leaveSuccess, setLeaveSuccess] = useState("");
  const [form, setForm] = useState({ leaveType: "SICK", fromDate: "", toDate: "", reason: "" });

  const loadRequests = useCallback(async () => {
    setLoadingRequests(true);
    setLeaveError("");
    try {
      setRequests(await payrollApi.myLeaveRequests());
    } catch (error) {
      setLeaveError(error.message);
    } finally {
      setLoadingRequests(false);
    }
  }, []);

  useEffect(() => { loadRequests(); }, [loadRequests]);

  const updateForm = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  };

  const submitLeaveRequest = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    setLeaveError("");
    setLeaveSuccess("");
    try {
      await payrollApi.requestMyLeave(form);
      setForm({ leaveType: "SICK", fromDate: "", toDate: "", reason: "" });
      setLeaveSuccess("Leave request submitted to Payroll Desk.");
      await loadRequests();
    } catch (error) {
      setLeaveError(error.message);
    } finally {
      setSubmitting(false);
    }
  };

  const today = localDate(new Date());

  return (
    <>
      {attendanceError && <div className="doctor-alert error" role="alert">{attendanceError}</div>}
      {attendanceSuccess && <div className="doctor-alert success" role="status">{attendanceSuccess}</div>}
      <section className="doctor-panel">
        <div className="doctor-panel-heading">
          <div><h2>Scheduled shift attendance</h2><p>Check in when you start your assigned shift and check out when it ends.</p></div>
        </div>
        {shiftsLoading ? <p className="doctor-empty">Loading your scheduled shifts…</p>
          : !shifts.length ? <p className="doctor-empty">No shifts are assigned to your doctor profile.</p>
          : <div className="doctor-table-scroll"><table className="doctor-table">
            <thead><tr><th>Date</th><th>Department</th><th>Shift</th><th>Status / times</th><th>Hours</th><th>Attendance</th></tr></thead>
            <tbody>{shifts.map((shift) => {
              const isToday = shift.shiftDate === today;
              return <tr key={shift.id}>
                <td>{shift.shiftDate}</td><td>{shift.department}</td><td>{shift.startTime}–{shift.endTime}</td>
                <td>{shift.status.replaceAll("_", " ")}
                  {shift.checkInAt && <small>In: {new Date(shift.checkInAt).toLocaleTimeString()}</small>}
                  {shift.checkOutAt && <small>Out: {new Date(shift.checkOutAt).toLocaleTimeString()}</small>}
                </td>
                <td>{hoursWorked(shift)}</td>
                <td>
                  {isToday && shift.status === "SCHEDULED" && <button type="button" className="doctor-open-button"
                    disabled={attendanceBusy} onClick={() => onRecordShiftAttendance(shift, "check-in")}>Check in</button>}
                  {isToday && shift.status === "ON_DUTY" && <button type="button" className="doctor-open-button"
                    disabled={attendanceBusy} onClick={() => onRecordShiftAttendance(shift, "check-out")}>Check out</button>}
                  {(!isToday || !["SCHEDULED", "ON_DUTY"].includes(shift.status)) && "—"}
                </td>
              </tr>;
            })}</tbody>
          </table></div>}
      </section>

      <section className="doctor-panel">
        <div className="doctor-panel-heading">
          <div><h2>Request leave</h2><p>Send your request to Payroll Desk for review. Approved leave is paid.</p></div>
        </div>
        <form className="doctor-leave-form" onSubmit={submitLeaveRequest}>
          <label>Leave type
            <select name="leaveType" value={form.leaveType} onChange={updateForm}>
              {["ANNUAL", "CASUAL", "EMERGENCY", "MATERNITY", "PATERNITY", "SICK"].map((type) =>
                <option key={type} value={type}>{type[0] + type.slice(1).toLowerCase()}</option>)}
            </select>
          </label>
          <label>From<input type="date" name="fromDate" required min={today} value={form.fromDate} onChange={updateForm} /></label>
          <label>To<input type="date" name="toDate" required min={form.fromDate || today} value={form.toDate} onChange={updateForm} /></label>
          <label className="doctor-leave-reason">Reason<textarea name="reason" required rows="2" maxLength="1000"
            value={form.reason} onChange={updateForm} /></label>
          <button className="doctor-submit" type="submit" disabled={submitting}>
            {submitting ? "Submitting…" : "Submit leave request"}
          </button>
        </form>
        {leaveError && <p className="doctor-alert error" role="alert">{leaveError}</p>}
        {leaveSuccess && <p className="doctor-alert success" role="status">{leaveSuccess}</p>}
      </section>

      <section className="doctor-panel">
        <div className="doctor-panel-heading"><div><h2>My leave requests</h2><p>Review request status and Payroll Desk decisions.</p></div></div>
        <div className="doctor-table-scroll"><table className="doctor-table">
          <thead><tr><th>Type</th><th>Dates</th><th>Reason</th><th>Status</th><th>Reviewed by</th></tr></thead>
          <tbody>
            {loadingRequests && <tr><td colSpan="5">Loading leave requests…</td></tr>}
            {!loadingRequests && requests.map((request) => <tr key={request.id}>
              <td>{request.leaveType}</td><td>{request.fromDate} – {request.toDate}</td>
              <td>{request.reason}</td><td><span className="doctor-status">{request.status.toLowerCase()}</span></td>
              <td>{request.reviewedBy || "—"}</td>
            </tr>)}
            {!loadingRequests && !requests.length && <tr><td colSpan="5">No leave requests yet.</td></tr>}
          </tbody>
        </table></div>
      </section>
    </>
  );
}
