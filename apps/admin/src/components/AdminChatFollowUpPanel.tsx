import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { AdminChatFollowUp } from '@/types';
import { FollowUpSelections } from '@/utils/adminChatFollowUp';
import React, { useMemo } from 'react';

interface AdminChatFollowUpPanelProps {
  followUp: AdminChatFollowUp;
  selections: FollowUpSelections;
  onChange: (next: FollowUpSelections) => void;
  onContinue: () => void;
  isSubmitting: boolean;
}

function isQuestionComplete(
  question: AdminChatFollowUp['questions'][number],
  selectedIds: string[] | undefined
): boolean {
  const count = selectedIds?.length ?? 0;
  return question.type === 'single' ? count === 1 : count > 0;
}

const AdminChatFollowUpPanel: React.FC<AdminChatFollowUpPanelProps> = ({
  followUp,
  selections,
  onChange,
  onContinue,
  isSubmitting,
}) => {
  const allAnswered = useMemo(
    () =>
      followUp.questions.every(question =>
        isQuestionComplete(question, selections[question.id])
      ),
    [followUp.questions, selections]
  );

  const toggleOption = (
    question: AdminChatFollowUp['questions'][number],
    optionId: string
  ) => {
    const current = selections[question.id] ?? [];

    if (question.type === 'single') {
      onChange({ ...selections, [question.id]: [optionId] });
      return;
    }

    const next = current.includes(optionId)
      ? current.filter(id => id !== optionId)
      : [...current, optionId];
    onChange({ ...selections, [question.id]: next });
  };

  return (
    <div className="mt-3 space-y-4 rounded-lg border border-gray-light-medium bg-white p-3">
      {followUp.questions.map(question => (
        <div key={question.id} className="space-y-2">
          <Label className="text-xs font-medium text-text-secondary">
            {question.label}
          </Label>
          <div className="flex flex-wrap gap-2">
            {question.options.map(option => {
              const isSelected = (selections[question.id] ?? []).includes(
                option.id
              );
              return (
                <Button
                  key={option.id}
                  type="button"
                  size="sm"
                  variant={isSelected ? 'primaryGreen' : 'outline'}
                  className="h-8 rounded-full px-3 text-xs"
                  disabled={isSubmitting}
                  onClick={() => toggleOption(question, option.id)}
                >
                  {option.label}
                </Button>
              );
            })}
          </div>
        </div>
      ))}

      <Button
        type="button"
        size="sm"
        variant="primaryGreen"
        disabled={!allAnswered || isSubmitting}
        onClick={onContinue}
      >
        Continue
      </Button>
    </div>
  );
};

export default AdminChatFollowUpPanel;
