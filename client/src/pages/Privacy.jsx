import { Link } from 'react-router-dom';

export default function Privacy() {
  return (
    <main className="auth-layout">
      <article className="auth-card" style={{ maxWidth: 760 }}>
        <h1 className="auth-card__title">Privacy Notice</h1>
        <p>Last updated: October 12, 2026</p>
        <section style={{ marginTop: 24 }}>
          <h2>Information processed</h2>
          <p>RMEIMS processes account, faculty profile, research, publication, review, compliance, communication, and audit information needed to administer University research.</p>
        </section>
        <section style={{ marginTop: 20 }}>
          <h2>Purpose and access</h2>
          <p>Information is used for research monitoring, evaluation, reporting, compliance, and institutional decision support. Access is limited according to role, ownership, and organizational scope.</p>
        </section>
        <section style={{ marginTop: 20 }}>
          <h2>Retention and security</h2>
          <p>Records are retained under applicable University schedules and protected through access controls, audit logging, encryption in transit, backups, and security monitoring.</p>
        </section>
        <section style={{ marginTop: 20 }}>
          <h2>Your rights</h2>
          <p>Requests to review or correct personal information, or questions about processing, should be directed to the University Data Protection Officer or the Research Office.</p>
        </section>
        <p style={{ marginTop: 28 }}><Link to="/register">Return to registration</Link></p>
      </article>
    </main>
  );
}
