import { useCallback, useEffect, useState } from "react";
import { api } from "./payrollApi";

export default function LeaveApprovals({ notify }) {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setRequests(await api.leaveRequests());
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const decide = async (request, decision) => {
    setBusyId(request.id);
    setError("");
    try {
      await api.decideLeaveRequest(request.id, decision);
      notify(decision === "approve" ? "Leave approved and marked as paid." : "Leave request rejected.");
      await load();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusyId("");
    }
  };

  return (
    <section className="card">
      <h2>Leave approvals</h2>
      <p className="sub">Review doctor leave requests across all pay periods. Approved weekdays are paid leave in attendance.</p>
      {error && <p className="warn" role="alert">{error}</p>}
      <div className="tw">
        <table>
          <thead><tr><th>Employee</th><th>Type</th><th>Dates</th><th>Reason</th><th>Status</th><th>Review</th></tr></thead>
          <tbody>
            {loading && <tr><td colSpan="6">Loading leave requests…</td></tr>}
            {!loading && requests.map((request) => (
              <tr key={request.id}>
                <td>{request.employeeName}<small>{request.employeeCode}</small></td>
                <td>{request.leaveType}</td>
                <td>{request.fromDate} – {request.toDate}</td>
                <td>{request.reason}</td>
                <td><span className={`pill ${request.status === "APPROVED" ? "ok" : request.status === "PENDING" ? "pend" : ""}`}>
                  {request.status}
                </span></td>
                <td>{request.status === "PENDING" ? <div className="row leave-review-actions">
                  <button className="btn sm" type="button" disabled={busyId === request.id}
                    onClick={() => decide(request, "approve")}>
                    {busyId === request.id ? "Saving…" : "Approve"}
                  </button>
                  <button className="btn sm ghost" type="button" disabled={busyId === request.id}
                    onClick={() => decide(request, "reject")}>Reject</button>
                </div> : request.reviewedBy ? `Reviewed by ${request.reviewedBy}` : "—"}</td>
              </tr>
            ))}
            {!loading && !requests.length && <tr><td colSpan="6">No leave requests to review.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
}
