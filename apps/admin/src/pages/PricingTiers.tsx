import GrantFormModal from '@/components/GrantFormModal';
import { Button } from '@/components/ui/button';
import { grantStatus, usePricingTiers } from '@/hooks/usePricingTiers';
import { GrantStatus, PricingTierGrant } from '@/types';
import React, { useEffect, useState } from 'react';

const STATUS_TICK_MS = 30 * 1000;

const TH =
  'px-6 py-4 text-left text-xs font-semibold text-gray-very-dark uppercase tracking-wider';
const TD = 'px-6 py-4 text-sm text-text-primary';

const STATUS_STYLE: Record<GrantStatus, string> = {
  scheduled: 'bg-gray-light text-gray-very-dark',
  active: 'bg-bingo-mint text-bingo-forest',
  ended: 'bg-red-100 text-error',
};

const formatDateTime = (value: string | null) =>
  value ? new Date(value).toLocaleString() : 'No end date';

const targetLabel = (grant: PricingTierGrant) => {
  if (grant.applies_to_all) return 'All users';
  if (grant.users.length === 1) return grant.users[0].email;
  return `${grant.users.length} users`;
};

const PricingTiers: React.FC = () => {
  const {
    grants,
    isLoading,
    isSaving,
    error,
    createGrant,
    updateGrant,
    deleteGrant,
  } = usePricingTiers();

  const [showCreate, setShowCreate] = useState(false);
  const [editing, setEditing] = useState<PricingTierGrant | undefined>();
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const [actionError, setActionError] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), STATUS_TICK_MS);
    return () => clearInterval(timer);
  }, []);

  const runAction = async (action: () => Promise<unknown>) => {
    setActionError(null);
    try {
      await action();
    } catch (failure) {
      setActionError(
        failure instanceof Error ? failure.message : 'The action failed'
      );
    }
  };

  const handleEndNow = (grant: PricingTierGrant) => {
    if (confirm('End this grant now? Affected users return to their other pricing.')) {
      runAction(() => updateGrant({ id: grant.id, changes: { end_now: true } }));
    }
  };

  const handleDelete = (grant: PricingTierGrant) => {
    if (confirm('Delete this scheduled grant?')) {
      runAction(() => deleteGrant(grant.id));
    }
  };

  return (
    <div className="p-6">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-bold text-primary-blue">Pricing Tiers</h1>
        <Button
          onClick={() => {
            setActionError(null);
            setShowCreate(true);
          }}
          variant="primaryGreen"
          size="pill"
        >
          + Create Grant
        </Button>
      </div>

      <p className="text-sm text-text-secondary mb-6">
        Every user pays standard prices unless a grant below applies to them.
        When several apply, the most favourable one wins.
      </p>

      {(error || actionError) && (
        <div className="bg-red-50 border-l-4 border-error text-error px-4 py-3 rounded-md mb-6">
          {actionError || error}
        </div>
      )}

      {isLoading ? (
        <div className="text-center py-8">Loading grants...</div>
      ) : (
        <div className="bg-white rounded-lg shadow-md overflow-hidden border border-gray-light-medium">
          <table className="min-w-full divide-y divide-gray-light-medium">
            <thead className="bg-gray-very-light">
              <tr>
                <th className={TH}>Applies to</th>
                <th className={TH}>Tier</th>
                <th className={TH}>Start</th>
                <th className={TH}>End</th>
                <th className={TH}>Note</th>
                <th className={TH}>Status</th>
                <th className={TH}>Actions</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-light-medium">
              {grants.length === 0 && (
                <tr>
                  <td colSpan={7} className={`${TD} text-center`}>
                    No grants yet. All users pay standard prices.
                  </td>
                </tr>
              )}
              {grants.map(grant => {
                const status = grantStatus(grant, now);
                const isGroup = !grant.applies_to_all && grant.users.length > 1;

                return (
                  <tr
                    key={grant.id}
                    className="hover:bg-gray-very-light transition-colors align-top"
                  >
                    <td className={TD}>
                      {isGroup ? (
                        <button
                          onClick={() =>
                            setExpandedId(
                              expandedId === grant.id ? null : grant.id
                            )
                          }
                          className="text-bingo-sky hover:text-bingo-navy"
                        >
                          {targetLabel(grant)}
                        </button>
                      ) : (
                        targetLabel(grant)
                      )}
                      {isGroup && expandedId === grant.id && (
                        <ul className="mt-2 text-xs text-text-secondary">
                          {grant.users.map(user => (
                            <li key={user.id}>{user.email}</li>
                          ))}
                        </ul>
                      )}
                    </td>
                    <td className={`${TD} capitalize`}>{grant.tier}</td>
                    <td className={TD}>{formatDateTime(grant.starts_at)}</td>
                    <td className={TD}>{formatDateTime(grant.ends_at)}</td>
                    <td className={TD}>{grant.note || '—'}</td>
                    <td className="px-6 py-4">
                      <span
                        className={`px-2 py-1 text-xs rounded-full font-medium capitalize ${STATUS_STYLE[status]}`}
                      >
                        {status}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-sm font-medium space-x-2">
                      {status !== 'ended' && !grant.applies_to_all && (
                        <button
                          onClick={() => setEditing(grant)}
                          className="text-bingo-sky hover:text-bingo-navy transition-colors"
                        >
                          Edit users
                        </button>
                      )}
                      {status === 'active' && (
                        <button
                          onClick={() => handleEndNow(grant)}
                          className="text-error hover:text-red-700 transition-colors"
                        >
                          End now
                        </button>
                      )}
                      {status === 'scheduled' && (
                        <button
                          onClick={() => handleDelete(grant)}
                          className="text-error hover:text-red-700 transition-colors"
                        >
                          Delete
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {(showCreate || editing) && (
        <GrantFormModal
          grant={editing}
          isSaving={isSaving}
          onClose={() => {
            setShowCreate(false);
            setEditing(undefined);
          }}
          onCreate={createGrant}
          onUpdateUsers={(id, changes) => updateGrant({ id, changes })}
        />
      )}
    </div>
  );
};

export default PricingTiers;
