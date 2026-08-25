import { useAuth } from '../../contexts/AuthContext.jsx';
import CommercializationSection from '../../components/publications/CommercializationSection.jsx';

export default function Commercialization() {
  const { user } = useAuth();

  return (
    <div className="content animate-in">
      <div className="content__header">
        <div>
          <h1 className="content__title">Commercialization</h1>
          <p className="content__subtitle">Products and outputs that have moved from research into the market.</p>
        </div>
      </div>

      <CommercializationSection user={user} />
    </div>
  );
}
