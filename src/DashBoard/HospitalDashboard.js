import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  FaUserInjured,
  FaCalendarCheck,
  FaUserMd,
  FaFileAlt,
  FaCogs,
  FaUserCircle,
  FaSignOutAlt,
  FaBookMedical,
  FaTachometerAlt,
  FaCreditCard
} from "react-icons/fa";
import { Ambulance as AmbulanceIcon, Building2, CalendarClock, Clock3, FileBadge, FlaskConical, Pill, Siren, UserRoundCheck, Users, Wallet } from "lucide-react";

import Header from "../company/Header";
import Footer from "../company/Footer";
import Patients from "../Patients/Patients";
import Dashboard from "../Admin/Dashboard";
import AppointmentsList from "../AppointmentsList/AppointmentsList";
import SettingsPage from "../Settings/SettingsPage";
import BookAppointment from "../Patients/BookAppointment"; 
import ReportViewer from "../ReportViewer/ReportViewer";
import PaymentPage from "../PaymentPage/PaymentPage";
import "./HospitalDashboard.css";
import DoctorProfile  from "../Doctors/DoctorProfile";
import Doctors from "../Doctors/Doctors";
import { apiFetch } from "../API/api";
import { getPortalPathForRoles } from "../Admin/roles";
import PharmacyPage from "../Operations/PharmacyPage";
import LabsDiagnosticsPage from "../Operations/LabsDiagnosticsPage";
import EmergencyTriagePage from "../Operations/EmergencyTriagePage";
import AmbulancePage from "../Operations/AmbulancePage";
import AmbulanceBillingPage from "../Operations/AmbulanceBillingPage";
import StaffShiftsPage from "../Operations/StaffShiftsPage";
import DischargePage from "../Operations/DischargePage";
import WardManagement from "../NursingWardManagement/WardManagement";
import NurseAssignmentPortal from "../NursingWardManagement/NurseAssignmentPortal";
import PayrollDesk from "../payrollDesk/PayrollDesk";
import NurseOvertimePage from "../Operations/NurseOvertimePage";

const HospitalDashboard = () => {
  const [activePage, setActivePage] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    const requestedPage = params.get("page");
    if (["nurse-management", "ward-management"].includes(requestedPage)) return requestedPage;
    return params.get("billing") === "1" ? "billing" : "dashboard";
  });
  const [username, setUsername] = useState("");
  const [roles, setRoles] = useState([]);
  const navigate = useNavigate();

  useEffect(() => {
    apiFetch("/users/me")
      .then((response) => response.ok ? response.json() : Promise.reject())
      .then((user) => {
        const assignedRoles = (user.roles || []).map((role) => String(role).replace(/^ROLE_/, "").toUpperCase());
        setUsername(user.username);
        setRoles(assignedRoles);
        if (assignedRoles.some((role) => ["NURSE", "HEAD_NURSE"].includes(role))
          && !assignedRoles.some((role) => ["SUPER_ADMIN", "HOSPITAL_ADMIN", "CLINIC_ADMIN"].includes(role))) {
          setActivePage("nurse-assignments");
        } else if (new URLSearchParams(window.location.search).get("billing") === "1"
          && !assignedRoles.some((role) => [
            "SUPER_ADMIN", "HOSPITAL_ADMIN", "CLINIC_ADMIN", "RECEPTIONIST", "CRM_EXECUTIVE",
            "BILLING_EXECUTIVE", "FINANCE",
          ].includes(role))) {
          setActivePage("dashboard");
        }
      })
      .catch(() => navigate("/UserLogin", { replace: true }));
  }, [navigate]);

  const nursingOnly = roles.some((role) => ["NURSE", "HEAD_NURSE"].includes(role))
    && !roles.some((role) => ["SUPER_ADMIN", "HOSPITAL_ADMIN", "CLINIC_ADMIN"].includes(role));
  const nursingAccess = roles.some((role) => [
    "SUPER_ADMIN", "HOSPITAL_ADMIN", "CLINIC_ADMIN", "CRM_EXECUTIVE", "NURSE", "HEAD_NURSE",
  ].includes(role));
  const payrollAccess = roles.some((role) => [
    "SUPER_ADMIN", "HOSPITAL_ADMIN", "CLINIC_ADMIN", "FINANCE", "HR",
  ].includes(role));
  const homePayrollAccess = payrollAccess && getPortalPathForRoles(roles) !== "/AdminDashboard";
  const financeApprovalAccess = roles.some((role) => ["FINANCE", "CRM_EXECUTIVE"].includes(role));
  const payslipAccess = !payrollAccess && roles.some((role) => [
    "NURSE", "HEAD_NURSE", "RECEPTIONIST", "CRM_EXECUTIVE", "BILLING_EXECUTIVE",
    "PHARMACIST", "LAB_TECHNICIAN",
  ].includes(role));
  const overtimeAccess = roles.some((role) => [
    "SUPER_ADMIN", "HOSPITAL_ADMIN", "CLINIC_ADMIN", "HR", "CRM_EXECUTIVE", "FINANCE", "NURSE", "HEAD_NURSE",
  ].includes(role));
  const overtimeApprovalAccess = roles.some((role) => [
    "SUPER_ADMIN", "HOSPITAL_ADMIN", "CLINIC_ADMIN", "HR", "CRM_EXECUTIVE", "FINANCE",
  ].includes(role));
  const appointmentAccess = roles.some((role) => [
    "SUPER_ADMIN", "HOSPITAL_ADMIN", "CLINIC_ADMIN", "RECEPTIONIST", "CRM_EXECUTIVE",
  ].includes(role));
  const billingAccess = roles.some((role) => [
    "SUPER_ADMIN", "HOSPITAL_ADMIN", "CLINIC_ADMIN", "RECEPTIONIST", "CRM_EXECUTIVE",
    "BILLING_EXECUTIVE", "FINANCE",
  ].includes(role));
  const ambulanceBillingAccess = roles.some((role) => [
    "SUPER_ADMIN", "HOSPITAL_ADMIN", "CLINIC_ADMIN", "BILLING_EXECUTIVE", "FINANCE",
  ].includes(role));
  const handleLogout = async () => {
    try {
      await apiFetch("/users/logout", { method: "POST" });
    } finally {
      navigate("/UserLogin", { replace: true });
    }
  };

  // Render the main content
  const renderContent = () => {
    switch (activePage) {
      case "dashboard":
        return <Dashboard />;
      case "book-appointment":
        if (!appointmentAccess) return <Dashboard />;
        return <BookAppointment username={username} />;
      case "patients":
        return <Patients />;
      case "appointments":
        return <AppointmentsList />;
      case "doctorsp":
        return <DoctorProfile />;
      case "reports":
        return <ReportViewer username={username} />;
      case "billing":
        return <PaymentPage username={username} />;
      case "discharges":
        return <DischargePage />;
      case "pharmacy":
        return <PharmacyPage />;
      case "laboratory":
        return <LabsDiagnosticsPage />;
      case "emergency":
        return <EmergencyTriagePage />;
      case "ambulance":
        return <AmbulancePage />;
      case "ambulance-billing":
        return ambulanceBillingAccess ? <AmbulanceBillingPage /> : <Dashboard />;
      case "staff-shifts":
        return <StaffShiftsPage />;
      case "nurse-management":
        return nursingAccess
          ? <WardManagement key="nurses" mode="nurses" onOpenWards={() => setActivePage("ward-management")} />
          : <Dashboard />;
      case "ward-management":
        return nursingAccess
          ? <WardManagement key="wards" mode="wards" onOpenWards={() => setActivePage("ward-management")} />
          : <Dashboard />;
      case "nurse-assignments":
        return roles.some((role) => ["NURSE", "HEAD_NURSE"].includes(role))
          ? <NurseAssignmentPortal /> : <Dashboard />;
      case "payroll":
        return homePayrollAccess ? <PayrollDesk initialTab="run" /> : <Dashboard />;
      case "finance-approval":
        return financeApprovalAccess ? <PayrollDesk initialTab="run" /> : <Dashboard />;
      case "nurse-overtime":
        return overtimeAccess ? <NurseOvertimePage canApprove={overtimeApprovalAccess} /> : <Dashboard />;
      case "DoctorTimeSlots":
        return <Doctors />;
      case "settings":
          return <SettingsPage />;
      default:
        return <Dashboard />;
    }
  };

  return (
    <div className="dashboard-container">
      <Header />

      <div className="dashboard-body">
        {/* Sidebar Navigation */}
        <div className="sidebar">
          <ul>
            {!nursingOnly && <>
            <li className={activePage === "dashboard" ? "active" : ""} aria-current={activePage === "dashboard" ? "page" : undefined} onClick={() => setActivePage("dashboard")}>
              <FaTachometerAlt /> Dashboard
            </li>
            {appointmentAccess && <li className={activePage === "book-appointment" ? "active" : ""} aria-current={activePage === "book-appointment" ? "page" : undefined} onClick={() => setActivePage("book-appointment")}>
              <FaBookMedical /> Book Appointment
            </li>}
            <li className={activePage === "patients" ? "active" : ""} aria-current={activePage === "patients" ? "page" : undefined} onClick={() => setActivePage("patients")}>
              <FaUserInjured /> Patients
            </li>
            <li className={activePage === "appointments" ? "active" : ""} aria-current={activePage === "appointments" ? "page" : undefined} onClick={() => setActivePage("appointments")}>
              <FaCalendarCheck /> Appointments
            </li>
            <li className={activePage === "doctorsp" ? "active" : ""} aria-current={activePage === "doctorsp" ? "page" : undefined} onClick={() => setActivePage("doctorsp")}>
              <FaUserMd /> Doctors
            </li>
            <li className={activePage === "reports" ? "active" : ""} aria-current={activePage === "reports" ? "page" : undefined} onClick={() => setActivePage("reports")}>
              <FaFileAlt /> Reports
            </li>
            {billingAccess && <li className={activePage === "billing" ? "active" : ""} aria-current={activePage === "billing" ? "page" : undefined} onClick={() => setActivePage("billing")}>
              <FaCreditCard /> Billing & Payments
            </li>}
            <li className={activePage === "discharges" ? "active" : ""} aria-current={activePage === "discharges" ? "page" : undefined} onClick={() => setActivePage("discharges")}>
              <FileBadge size={16} /> Discharge &amp; Claims
            </li>
            <li className={activePage === "DoctorTimeSlots" ? "active" : ""} aria-current={activePage === "DoctorTimeSlots" ? "page" : undefined} onClick={() => setActivePage("DoctorTimeSlots")}>
              <FaCalendarCheck /> Doctor Schedule
            </li>
            <li className={activePage === "staff-shifts" ? "active" : ""} aria-current={activePage === "staff-shifts" ? "page" : undefined} onClick={() => setActivePage("staff-shifts")}>
              <CalendarClock size={16} /> Staff &amp; Shifts
            </li>
            </>}
            {roles.some((role) => ["NURSE", "HEAD_NURSE"].includes(role)) && <li className={activePage === "nurse-assignments" ? "active" : ""} aria-current={activePage === "nurse-assignments" ? "page" : undefined} onClick={() => setActivePage("nurse-assignments")}>
              <UserRoundCheck size={16} /> Nurse Assignments
            </li>}
            {overtimeAccess && <li className={activePage === "nurse-overtime" ? "active" : ""} aria-current={activePage === "nurse-overtime" ? "page" : undefined} onClick={() => setActivePage("nurse-overtime")}>
              <Clock3 size={16} /> Overtime Requests
            </li>}
            {nursingAccess && (!nursingOnly || roles.includes("HEAD_NURSE")) && <>
            <li className={activePage === "nurse-management" ? "active" : ""} aria-current={activePage === "nurse-management" ? "page" : undefined} onClick={() => setActivePage("nurse-management")}>
              <Users size={16} /> Nurse Management
            </li>
            <li className={activePage === "ward-management" ? "active" : ""} aria-current={activePage === "ward-management" ? "page" : undefined} onClick={() => setActivePage("ward-management")}>
              <Building2 size={16} /> Ward Management
            </li>
            </>}
            {payslipAccess && <li className={activePage === "payroll" ? "active" : ""} aria-current={activePage === "payroll" ? "page" : undefined} onClick={() => setActivePage("payroll")}>
              <Wallet size={16} /> My payslips
            </li>}
            {homePayrollAccess && <li className={activePage === "payroll" ? "active" : ""} aria-current={activePage === "payroll" ? "page" : undefined} onClick={() => setActivePage("payroll")}>
              <Wallet size={16} /> Payroll 360
            </li>}
            {financeApprovalAccess && <li className={activePage === "finance-approval" ? "active" : ""} aria-current={activePage === "finance-approval" ? "page" : undefined} onClick={() => setActivePage("finance-approval")}>
              <Wallet size={16} /> Finance approvals
            </li>}
            {!nursingOnly && <>
            <li className={activePage === "pharmacy" ? "active" : ""} aria-current={activePage === "pharmacy" ? "page" : undefined} onClick={() => setActivePage("pharmacy")}>
              <Pill size={16} /> Pharmacy
            </li>
            <li className={activePage === "laboratory" ? "active" : ""} aria-current={activePage === "laboratory" ? "page" : undefined} onClick={() => setActivePage("laboratory")}>
              <FlaskConical size={16} /> Lab &amp; Diagnostics
            </li>
            <li className={activePage === "emergency" ? "active" : ""} aria-current={activePage === "emergency" ? "page" : undefined} onClick={() => setActivePage("emergency")}>
              <Siren size={16} /> Triage &amp; Emergency
            </li>
            {roles.some((role) => [
              "SUPER_ADMIN", "HOSPITAL_ADMIN", "CLINIC_ADMIN", "CRM_EXECUTIVE",
              "RECEPTIONIST", "BILLING_EXECUTIVE", "FINANCE",
            ].includes(role)) && <li className={activePage === "ambulance" ? "active" : ""} aria-current={activePage === "ambulance" ? "page" : undefined} onClick={() => setActivePage("ambulance")}>
              <AmbulanceIcon size={16} /> Ambulance booking
            </li>}
            {ambulanceBillingAccess && <li className={activePage === "ambulance-billing" ? "active" : ""} aria-current={activePage === "ambulance-billing" ? "page" : undefined} onClick={() => setActivePage("ambulance-billing")}>
              <FaCreditCard /> Ambulance billing
            </li>}
            <li className={activePage === "settings" ? "active" : ""} aria-current={activePage === "settings" ? "page" : undefined} onClick={() => setActivePage("settings")}>
              <FaCogs /> Settings
            </li>
            </>}
          </ul>
        </div>

        {/* Main Content */}
        <div className="main-content">{renderContent()}</div>
      </div>

      {/* Top-right Profile and Logout */}
      <div className="top-right-icons">
        <div className="user-profile">
          <FaUserCircle />
          <span>: {username || "Guest"}</span>
        </div>
        <div className="logout" onClick={handleLogout} style={{ cursor: "pointer" }}>
          <FaSignOutAlt />
        </div>
      </div>

      <Footer />
    </div>
  );
};

export default HospitalDashboard;
