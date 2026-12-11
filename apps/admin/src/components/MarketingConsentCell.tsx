import { User } from '@/types';
import React from 'react';

interface MarketingConsentCellProps {
  user: User;
  onOptOut: (user: User) => void;
}

const MarketingConsentCell: React.FC<MarketingConsentCellProps> = ({
  user,
  onOptOut,
}) => {
  const optedIn = !!user.marketing_consent;
  const label = optedIn
    ? 'Opted in'
    : user.marketing_consent_at
      ? 'Withdrawn'
      : 'No';

  return (
    <div>
      <span
        className={`px-2 py-1 text-xs rounded-full font-medium ${
          optedIn ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'
        }`}
      >
        {label}
      </span>
      {user.marketing_consent_at && (
        <div className="text-xs text-text-secondary mt-1">
          {new Date(user.marketing_consent_at).toLocaleDateString()}
        </div>
      )}
      {optedIn && (
        <button
          onClick={() => onOptOut(user)}
          className="block text-xs text-error hover:text-red-700 transition-colors mt-1"
        >
          Opt out
        </button>
      )}
    </div>
  );
};

export default MarketingConsentCell;
