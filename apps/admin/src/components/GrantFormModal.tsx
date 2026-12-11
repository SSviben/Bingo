import UserPicker from '@/components/UserPicker';
import {
  CreateGrantRequest,
  GrantTier,
  GrantUser,
  PricingTierGrant,
  UpdateGrantRequest,
} from '@/types';
import React, { useState } from 'react';

const FIELD =
  'w-full px-3 py-2 border border-gray-light-medium rounded-md focus:outline-none focus:ring-2 focus:ring-primary-green';
const LABEL = 'block text-sm font-medium text-text-secondary mb-2';

interface GrantFormModalProps {
  grant?: PricingTierGrant;
  isSaving: boolean;
  onClose: () => void;
  onCreate: (grant: CreateGrantRequest) => Promise<unknown>;
  onUpdate: (id: string, changes: UpdateGrantRequest) => Promise<unknown>;
}

const GrantFormModal: React.FC<GrantFormModalProps> = ({
  grant,
  isSaving,
  onClose,
  onCreate,
  onUpdate,
}) => {
  const [appliesToAll, setAppliesToAll] = useState(grant?.applies_to_all ?? false);
  const [users, setUsers] = useState<GrantUser[]>(grant?.users ?? []);
  const [tier, setTier] = useState<GrantTier>(grant?.tier ?? 'discounted');
  const [startsAt, setStartsAt] = useState('');
  const [hasEnd, setHasEnd] = useState(true);
  const [durationDays, setDurationDays] = useState('15');
  const [note, setNote] = useState(grant?.note ?? '');
  const [formError, setFormError] = useState<string | null>(null);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);

    if (!appliesToAll && users.length === 0) {
      setFormError('Select at least one user.');
      return;
    }

    const days = Number(durationDays);
    if (!grant && hasEnd && (!Number.isInteger(days) || days < 1)) {
      setFormError('Duration must be a whole number of days, 1 or more.');
      return;
    }

    if (!grant && startsAt && new Date(startsAt).getTime() < Date.now()) {
      setFormError('The start cannot be in the past. Leave it empty to start now.');
      return;
    }

    if (
      !grant &&
      appliesToAll &&
      tier === 'complimentary' &&
      !confirm(
        'This makes every paid challenge free for ALL users for the whole period. Continue?'
      )
    ) {
      return;
    }

    try {
      if (grant) {
        await onUpdate(grant.id, {
          ...(!appliesToAll && { user_ids: users.map(user => user.id) }),
          note: note.trim(),
        });
      } else {
        await onCreate({
          ...(appliesToAll
            ? { applies_to_all: true }
            : { user_ids: users.map(user => user.id) }),
          tier,
          ...(startsAt && { starts_at: new Date(startsAt).toISOString() }),
          ...(hasEnd && { duration_days: days }),
          ...(note.trim() && { note: note.trim() }),
        });
      }
      onClose();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Failed to save');
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-lg max-w-lg w-full p-6 shadow-xl max-h-[90vh] overflow-y-auto">
        <h2 className="text-2xl font-bold text-primary-blue mb-4">
          {grant ? 'Edit Grant' : 'Create Pricing Tier Grant'}
        </h2>

        <form onSubmit={handleSubmit}>
          {!grant && (
            <>
              <div className="mb-4">
                <label className={LABEL}>Tier</label>
                <select
                  value={tier}
                  onChange={e => setTier(e.target.value as GrantTier)}
                  className={FIELD}
                >
                  <option value="discounted">
                    Discounted ($12.99 / $17.99 / upgrade $4.99)
                  </option>
                  <option value="complimentary">Complimentary (free)</option>
                </select>
              </div>

              <div className="mb-4">
                <label className={LABEL}>Applies to</label>
                <div className="flex gap-6 text-sm text-text-primary">
                  <label className="flex items-center gap-2">
                    <input
                      type="radio"
                      checked={!appliesToAll}
                      onChange={() => setAppliesToAll(false)}
                    />
                    Selected users
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="radio"
                      checked={appliesToAll}
                      onChange={() => setAppliesToAll(true)}
                    />
                    All users
                  </label>
                </div>
              </div>
            </>
          )}

          {!appliesToAll && (
            <div className="mb-4">
              <label className={LABEL}>Users</label>
              <UserPicker selected={users} onChange={setUsers} />
            </div>
          )}

          {!grant && (
            <>
              <div className="mb-4">
                <label className={LABEL}>Start (leave empty to start now)</label>
                <input
                  type="datetime-local"
                  value={startsAt}
                  onChange={e => setStartsAt(e.target.value)}
                  className={FIELD}
                />
              </div>

              <div className="mb-4">
                <label className={LABEL}>Duration (days)</label>
                <input
                  type="number"
                  min="1"
                  value={durationDays}
                  disabled={!hasEnd}
                  onChange={e => setDurationDays(e.target.value)}
                  className={`${FIELD} disabled:opacity-50`}
                />
                <label className="flex items-center gap-2 mt-2 text-sm text-text-primary">
                  <input
                    type="checkbox"
                    checked={!hasEnd}
                    onChange={e => setHasEnd(!e.target.checked)}
                  />
                  No end date
                </label>
              </div>
            </>
          )}

          <div className="mb-4">
            <label className={LABEL}>Note (optional)</label>
            <input
              type="text"
              maxLength={255}
              value={note}
              onChange={e => setNote(e.target.value)}
              placeholder="e.g., Black Friday sale"
              className={FIELD}
            />
            <p className="mt-2 text-xs text-text-secondary">
              {tier === 'discounted'
                ? 'Shown in the app above the Premium and Pro prices for users on this grant, until it ends. Keep it short (about 25 characters). Leave empty to show nothing.'
                : 'Internal only. Never shown in the app.'}
            </p>
          </div>

          {formError && (
            <div className="bg-red-50 border-l-4 border-error text-error px-4 py-2 rounded-md mb-4 text-sm">
              {formError}
            </div>
          )}

          <div className="flex space-x-3">
            <button
              type="submit"
              disabled={isSaving}
              className="flex-1 bg-primary-green text-white py-2 px-4 rounded-full hover:bg-bingo-forest disabled:opacity-50 transition-all font-medium"
            >
              {isSaving ? 'Saving...' : grant ? 'Save' : 'Create'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex-1 bg-gray-light text-text-primary py-2 px-4 rounded-full hover:bg-gray-light-medium transition-all font-medium"
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default GrantFormModal;
