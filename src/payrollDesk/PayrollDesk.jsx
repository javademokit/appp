import { useCallback, useEffect, useMemo, useState } from "react";
import { monthOptions } from "./utils";
import Dashboard from "./Dashboard.jsx";
import Attendance from "./Attendance.jsx";
import Payroll from "./Payroll.jsx";
import Structures from "./Structures.jsx";
import Employees from "./Employees.jsx";
import LeaveApprovals from "./LeaveApprovals.jsx";
import OvertimeAllowances from "../pages/payroll/OvertimeAllowances";
import { apiFetch } from "../API/api";
import { normalizeRoles } from "../Admin/roles";
import "./payrollDesk.css";

const TABS = [["dash", "Dashboard"], ["att", "Attendance"], ["run", "Payroll"], ["str", "Structures"], ["emp", "Employees"]];

export default function PayrollDesk({ initialTab = "dash" }) {
  const months = useMemo(monthOptions, []);
  const [tab, setTab] = useState(initialTab);
  const [month, setMonth] = useState(months[0].value);
  const [toast, setToast] = useState("");
  const [canReviewLeaves, setCanReviewLeaves] = useState(false);
  const [canReviewOvertime, setCanReviewOvertime] = useState(false);
  const [canConfigureOvertime, setCanConfigureOvertime] = useState(false);
  const notify = useCallback((m) => { setToast(m); setTimeout(() => setToast(""), 3200); }, []);
  const monthLabel = months.find((m) => m.value === month).label;
  const tabs = [
    ...TABS,
    ...(canReviewOvertime ? [["overtime", "Overtime approvals"]] : []),
    ...(canReviewLeaves ? [["leave", "Leave approvals"]] : []),
  ];

  useEffect(() => { setTab(initialTab); }, [initialTab]);
  useEffect(() => {
    let active = true;
    apiFetch("/users/me")
      .then(async (response) => {
        if (!response.ok) throw new Error("Could not verify access to Payroll Desk");
        const account = await response.json();
        const roles = normalizeRoles(account.roles);
        if (active) {
          setCanReviewLeaves(roles.some((role) =>
            ["SUPER_ADMIN", "HOSPITAL_ADMIN", "CLINIC_ADMIN", "HR"].includes(role)));
          const canReview = roles.some((role) =>
            ["SUPER_ADMIN", "HOSPITAL_ADMIN", "CLINIC_ADMIN", "HR", "CRM_EXECUTIVE", "FINANCE"].includes(role));
          setCanReviewOvertime(canReview);
          setCanConfigureOvertime(roles.some((role) =>
            ["SUPER_ADMIN", "HOSPITAL_ADMIN", "CLINIC_ADMIN", "HR"].includes(role)));
          if (roles.includes("CRM_EXECUTIVE")
            && !roles.some((role) => ["SUPER_ADMIN", "HOSPITAL_ADMIN", "CLINIC_ADMIN", "HR", "FINANCE"].includes(role))) {
            setTab("overtime");
          }
        }
      })
      .catch((error) => { if (active) notify(error.message); });
    return () => { active = false; };
  }, [notify]);

  return (
    <div className="payroll-desk">
      <div className="wrap">
        <header>
          <div><h2>Payroll Desk</h2><div className="sub">Attendance, salary structures and monthly payroll</div></div>
          <div className="row" style={{ margin: 0 }}>
            <select aria-label="Pay period" value={month} onChange={(e) => setMonth(e.target.value)}>
              {months.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
            </select>
            <nav aria-label="Payroll pages">{tabs.map(([k, l]) => <button key={k} type="button" className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{l}</button>)}</nav>
          </div>
        </header>

        {tab === "dash" && <Dashboard month={month} notify={notify} />}
        {tab === "att" && <Attendance month={month} monthLabel={monthLabel} notify={notify}
          canReviewShiftHours={canReviewLeaves} />}
        {tab === "run" && <Payroll month={month} monthLabel={monthLabel} notify={notify} />}
        {tab === "str" && <Structures notify={notify} />}
        {tab === "emp" && <Employees notify={notify} />}
        {tab === "overtime" && canReviewOvertime
          && <OvertimeAllowances canApprove canConfigure={canConfigureOvertime}
            title="Overtime requests & payments" />}
        {tab === "leave" && canReviewLeaves && <LeaveApprovals notify={notify} />}
        {toast && <div className="toast" role="status">{toast}</div>}
      </div>
    </div>
  );
}
