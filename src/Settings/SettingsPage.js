import React from 'react';
import './SettingsPage.css';

export default function SettingsPage() {
  return (
    <main className="employee-setup">
      <header className="employee-setup-heading">
        <div>
          <h1>Employee setup has moved</h1>
          <p>Employee records, roles, and payroll are managed in Payroll Desk.</p>
        </div>
      </header>
      <a className="employee-setup-primary" href="/PayrollPortal">
        Open Payroll Desk
      </a>
    </main>
  );
}
