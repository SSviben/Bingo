import AdminChatFollowUpPanel from '@/components/AdminChatFollowUpPanel';
import {
  buildFollowUpSummary,
  FollowUpSelections,
} from '@/utils/adminChatFollowUp';
import { formatAdminChatAnswer } from '@/utils/adminChatFormat';
import { Button } from '@/components/ui/button';
import { adminChatService } from '@/services/adminChatService';
import { AdminChatMessage, AdminChatResponse } from '@/types';
import { Loader2, Send } from 'lucide-react';
import React, { FormEvent, useMemo, useState } from 'react';

type ChatMessage = AdminChatMessage & {
  followUp?: AdminChatResponse['followUp'];
  requiresFollowUp?: boolean;
};

const AdminChat: React.FC = () => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingFollowUpIndex, setPendingFollowUpIndex] = useState<
    number | null
  >(null);
  const [followUpSelections, setFollowUpSelections] =
    useState<FollowUpSelections>({});

  const hasPendingFollowUp = pendingFollowUpIndex !== null;

  const canSend = useMemo(
    () => draft.trim().length > 0 && !isSending && !hasPendingFollowUp,
    [draft, isSending, hasPendingFollowUp]
  );

  const appendAssistantMessage = (result: AdminChatResponse) => {
    if (result.requiresFollowUp && result.followUp) {
      setMessages(prev => {
        const nextIndex = prev.length;
        setPendingFollowUpIndex(nextIndex);
        setFollowUpSelections({});
        return [
          ...prev,
          {
            role: 'assistant',
            content: result.followUp.message,
            followUp: result.followUp,
            requiresFollowUp: true,
          },
        ];
      });
      return;
    }

    setPendingFollowUpIndex(null);
    setFollowUpSelections({});
    setMessages(prev => [
      ...prev,
      {
        role: 'assistant',
        content: result.answer ?? 'No answer returned.',
      },
    ]);
  };

  const sendConversation = async (nextMessages: AdminChatMessage[]) => {
    setError(null);
    setIsSending(true);

    try {
      const result = await adminChatService.send(nextMessages);
      appendAssistantMessage(result);
    } catch (sendError) {
      const message =
        sendError instanceof Error
          ? sendError.message
          : 'Unable to fetch response';
      setError(message);
    } finally {
      setIsSending(false);
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const content = draft.trim();
    if (!content || isSending || hasPendingFollowUp) {
      return;
    }

    const nextMessages: AdminChatMessage[] = [
      ...messages,
      { role: 'user', content },
    ];
    setMessages(nextMessages);
    setDraft('');
    await sendConversation(nextMessages);
  };

  const handleFollowUpContinue = async () => {
    if (
      pendingFollowUpIndex === null ||
      isSending ||
      !messages[pendingFollowUpIndex]?.followUp
    ) {
      return;
    }

    const followUp = messages[pendingFollowUpIndex].followUp;
    if (!followUp) {
      return;
    }

    const summary = buildFollowUpSummary(followUp, followUpSelections);
    const nextMessages: AdminChatMessage[] = [
      ...messages,
      { role: 'user', content: summary },
    ];

    setMessages(nextMessages);
    setPendingFollowUpIndex(null);
    setFollowUpSelections({});
    await sendConversation(nextMessages);
  };

  return (
    <div className="p-6 h-screen flex flex-col gap-4">
      <div>
        <h1 className="text-3xl font-bold text-primary-blue">Admin Chat</h1>
        <p className="text-sm text-text-secondary mt-1">
          Ask operational questions and query database tools through the assistant.
        </p>
      </div>

      <div className="flex-1 rounded-lg border border-gray-light-medium bg-white overflow-y-auto p-4 space-y-3">
        {messages.length === 0 && (
          <p className="text-sm text-text-secondary">
            Start with a question like &quot;Show today&apos;s active challenges count&quot;.
          </p>
        )}

        {messages.map((message, index) => (
          <div
            key={`${message.role}-${index}`}
            className={`max-w-[85%] rounded-lg px-3 py-2 text-sm whitespace-pre-wrap ${
              message.role === 'user'
                ? 'ml-auto bg-primary-blue text-white'
                : 'bg-gray-very-light text-text-primary'
            }`}
          >
            {formatAdminChatAnswer(message.content)}

            {message.followUp &&
              pendingFollowUpIndex === index &&
              message.requiresFollowUp && (
                <AdminChatFollowUpPanel
                  followUp={message.followUp}
                  selections={followUpSelections}
                  onChange={setFollowUpSelections}
                  onContinue={handleFollowUpContinue}
                  isSubmitting={isSending}
                />
              )}
          </div>
        ))}

        {isSending && (
          <div className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm bg-gray-very-light text-text-secondary">
            <Loader2 className="w-4 h-4 animate-spin" />
            Generating response...
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </div>
      )}

      {hasPendingFollowUp && (
        <p className="text-xs text-text-secondary">
          Select follow-up options above, then press Continue.
        </p>
      )}

      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          value={draft}
          onChange={event => setDraft(event.target.value)}
          placeholder={
            hasPendingFollowUp
              ? 'Complete follow-up selections above...'
              : 'Type your admin question...'
          }
          className="flex-1 rounded-lg border border-gray-light-medium px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-green"
          disabled={isSending || hasPendingFollowUp}
        />
        <Button type="submit" disabled={!canSend} className="gap-2">
          <Send className="w-4 h-4" />
          Send
        </Button>
      </form>
    </div>
  );
};

export default AdminChat;
