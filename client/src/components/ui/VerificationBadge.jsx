import StatusBadge from './StatusBadge.jsx';

/**
 * Where a faculty-reported record stands with ORME (migration 079). A returned
 * record shows what ORME asked to be corrected, so the owner can act on it
 * from the list without opening anything else.
 */
export default function VerificationBadge({ record }) {
  const status = record?.verification_status || 'for_verification';
  return (
    <div className="verification-badge">
      <StatusBadge status={status} />
      {status === 'returned' && record.verification_remarks && (
        <div className="verification-badge__remarks" title={record.verification_remarks}>
          {record.verification_remarks}
        </div>
      )}
    </div>
  );
}
