import OvertimeAllowances from '../pages/payroll/OvertimeAllowances';
import './Operations.css';
import './PayrollPage.css';

export default function NurseOvertimePage({ canApprove }) {
  return (
    <section className="workflow-page" aria-labelledby="nurse-overtime-title">
      <header className="workflow-header">
        <div>
          <p className="workflow-eyebrow">People operations</p>
          <h1 id="nurse-overtime-title">{canApprove ? 'Overtime approvals' : 'My overtime requests'}</h1>
          <p>{canApprove
            ? 'Review employee claims, choose separate payment or optional salary inclusion, and record payouts.'
            : 'Submit overtime you have worked and track approval and payment status.'}</p>
        </div>
      </header>
      <OvertimeAllowances
        canApprove={canApprove}
        title={canApprove ? 'Nurse overtime claims' : 'Overtime request history'}
      />
    </section>
  );
}
