import { useEffect } from 'react';
import FacultyResearchStatus from '../components/layout/FacultyResearchStatus.jsx';
import './FacultyResearchOutput.css';

export default function FacultyResearchOutput() {
  useEffect(() => {
    document.title = 'My Research Requirement | EVSU RMEIMS';
  }, []);

  return (
    <main className="content animate-in faculty-output-page">
      <header className="content__header">
        <div>
          <div className="faculty-output-page__eyebrow">
            <i className="fas fa-chart-simple" /> My research performance
          </div>
          <h1 className="content__title">My Research Requirement</h1>
          <p className="content__subtitle">
            Track your annual research requirement and clearance status in one place.
          </p>
        </div>
      </header>

      <FacultyResearchStatus variant="page" defaultExpanded />
    </main>
  );
}
