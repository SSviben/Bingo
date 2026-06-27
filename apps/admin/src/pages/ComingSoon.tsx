import React from 'react';
import { Bot } from 'lucide-react';

interface ComingSoonProps {
  title?: string;
  description?: string;
  icon?: React.ComponentType<{ className?: string }>;
}

/**
 * Generic placeholder for features that are built but not yet enabled. Used for
 * the Admin Chat route while that feature is held back. The underlying
 * implementation still lives in `pages/AdminChat.tsx`.
 */
const ComingSoon: React.FC<ComingSoonProps> = ({
  title = 'Coming Soon',
  description = 'This feature is on the way. Check back soon.',
  icon: Icon = Bot,
}) => {
  return (
    <div className="flex min-h-[70vh] items-center justify-center p-6">
      <div className="flex max-w-md flex-col items-center text-center">
        <div className="mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-primary-green/10">
          <Icon className="h-10 w-10 text-primary-green" />
        </div>
        <span className="mb-3 inline-block rounded-full bg-primary-green/10 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-primary-green">
          Coming Soon
        </span>
        <h1 className="mb-2 text-2xl font-bold text-primary-blue">{title}</h1>
        <p className="text-sm text-gray-very-dark/70">{description}</p>
      </div>
    </div>
  );
};

export default ComingSoon;
