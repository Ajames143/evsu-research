import { Link } from 'react-router-dom';

export default function Terms() {
  return (
    <main className="auth-layout">
      <article className="auth-card" style={{ maxWidth: 760 }}>
        <h1 className="auth-card__title">Terms of Use</h1>
        <p>Last updated: October 12, 2026</p>
        <section style={{ marginTop: 24 }}>
          <h2>Authorized use</h2>
          <p>RMEIMS is an official Eastern Visayas State University system for research administration. Use your own account, provide accurate records, and access information only for legitimate university duties.</p>
        </section>
        <section style={{ marginTop: 20 }}>
          <h2>Account responsibility</h2>
          <p>Keep credentials confidential and report suspected unauthorized access promptly. Activity may be logged for security, accountability, and records-management purposes.</p>
        </section>
        <section style={{ marginTop: 20 }}>
          <h2>Research records</h2>
          <p>Users remain responsible for the accuracy, lawful collection, and appropriate disclosure of submitted research information and supporting documents.</p>
        </section>
        <section style={{ marginTop: 20 }}>
          <h2>Availability and changes</h2>
          <p>The University may maintain, suspend, or update the service and these terms to meet operational, legal, and security requirements.</p>
        </section>
        <p style={{ marginTop: 28 }}><Link to="/register">Return to registration</Link></p>
      </article>
    </main>
  );
}
