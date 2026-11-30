import { userService } from '@/services/userService';
import { GrantUser } from '@/types';
import { useQuery } from '@tanstack/react-query';
import { X } from 'lucide-react';
import React, { useEffect, useState } from 'react';

const SEARCH_DELAY_MS = 300;
const RESULT_LIMIT = 20;

interface UserPickerProps {
  selected: GrantUser[];
  onChange: (users: GrantUser[]) => void;
}

const UserPicker: React.FC<UserPickerProps> = ({ selected, onChange }) => {
  const [term, setTerm] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => setSearch(term.trim()), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [term]);

  const { data, isFetching } = useQuery({
    queryKey: ['user-picker', search],
    queryFn: () =>
      userService.getUsers({
        search,
        role: 'user',
        pageNumber: 1,
        pageSize: RESULT_LIMIT,
      }),
  });

  const selectedIds = new Set(selected.map(user => user.id));

  const toggle = (user: GrantUser) => {
    onChange(
      selectedIds.has(user.id)
        ? selected.filter(item => item.id !== user.id)
        : [...selected, user]
    );
  };

  return (
    <div>
      {selected.length > 0 && (
        <div className="flex flex-wrap gap-2 mb-2">
          {selected.map(user => (
            <span
              key={user.id}
              className="inline-flex items-center gap-1 bg-bingo-mint text-bingo-forest text-xs px-2 py-1 rounded-full"
            >
              {user.email}
              <button
                type="button"
                onClick={() => toggle(user)}
                aria-label={`Remove ${user.email}`}
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      <input
        type="text"
        value={term}
        onChange={e => setTerm(e.target.value)}
        onKeyDown={e => {
          if (e.key === 'Enter') e.preventDefault();
        }}
        placeholder="Search users by name or email..."
        className="w-full px-3 py-2 border border-gray-light-medium rounded-md focus:outline-none focus:ring-2 focus:ring-primary-green"
      />

      <div className="mt-2 max-h-48 overflow-y-auto border border-gray-light-medium rounded-md">
        {isFetching && (
          <div className="px-3 py-2 text-sm text-text-secondary">Searching...</div>
        )}
        {!isFetching && (data?.users.length ?? 0) === 0 && (
          <div className="px-3 py-2 text-sm text-text-secondary">No users found</div>
        )}
        {!isFetching &&
          data?.users.map(user => (
            <label
              key={user.id}
              className="flex items-center gap-2 px-3 py-2 text-sm hover:bg-gray-very-light cursor-pointer"
            >
              <input
                type="checkbox"
                checked={selectedIds.has(user.id)}
                onChange={() => toggle(user)}
              />
              <span className="text-text-primary">
                {user.first_name} {user.last_name}
              </span>
              <span className="text-text-secondary">{user.email}</span>
            </label>
          ))}
      </div>
    </div>
  );
};

export default UserPicker;
