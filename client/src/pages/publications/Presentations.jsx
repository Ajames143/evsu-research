import { useAuth } from '../../contexts/AuthContext.jsx';
import PresentationsSection from '../../components/publications/PresentationsSection.jsx';

export default function Presentations() {
  const { user } = useAuth();

  return (
    <div className="content animate-in">
      <div className="content__header">
        <div>
          <h1 className="content__title">Presentation</h1>
          <p className="content__subtitle">Conference presentations, with their abstracts, acceptance letters, travel authorities, and certificates.</p>
        </div>
      </div>

      <PresentationsSection user={user} />
    </div>
  );
}
