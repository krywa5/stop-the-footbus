import type React from 'react';
import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useTranslation } from 'react-i18next';
import { MessageSquare, Send } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { PlayerIdentityBadge } from '@/components/game/PlayerIdentityBadge';
import { cn, registerInput } from '@/lib/utils';
import type { RoomChatMessage } from '@/types/game';

const chatFormSchema = z.object({
  text: z.string().trim().min(1).max(300),
});

type ChatFormValues = z.infer<typeof chatFormSchema>;

export interface RoomChatPanelProps {
  messages: RoomChatMessage[];
  currentParticipantId: string;
  onSendMessage: (text: string) => Promise<void> | void;
  className?: string;
}

function formatMessageTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('pl-PL', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return '';
  }
}

export const RoomChatPanel: React.FC<RoomChatPanelProps> = ({
  messages,
  currentParticipantId,
  onSendMessage,
  className,
}) => {
  const { t } = useTranslation();
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const [isSending, setIsSending] = useState(false);

  const form = useForm<ChatFormValues>({
    resolver: zodResolver(chatFormSchema),
    defaultValues: { text: '' },
  });

  const watchedText = form.watch('text');

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages.length]);

  const handleSubmit = async (values: ChatFormValues) => {
    if (isSending) return;
    setIsSending(true);
    try {
      await onSendMessage(values.text);
      form.reset({ text: '' });
    } finally {
      setIsSending(false);
    }
  };

  return (
    <Card className={cn('flex flex-col border-border/80', className)}>
      <CardHeader className="pb-3 border-b border-border/60">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <MessageSquare className="h-4 w-4 text-emerald-400" />
            <span>{t('game.chatTitle')}</span>
          </CardTitle>
          <Badge variant="secondary" className="font-mono text-[11px]">
            {messages.length}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col gap-3 p-4">
        <div
          ref={scrollContainerRef}
          data-testid="room-chat-messages"
          className="h-56 lg:h-96 overflow-y-auto space-y-2.5 pr-1"
        >
          {messages.length === 0 ? (
            <div className="flex h-full items-center justify-center text-center px-3">
              <p className="text-xs text-muted-foreground leading-relaxed">
                {t('game.chatEmpty')}
              </p>
            </div>
          ) : (
            messages.map((msg) => {
              const isMine = msg.participantId === currentParticipantId;
              return (
                <div
                  key={msg.id}
                  className={cn(
                    'rounded-xl border px-3 py-2 text-xs space-y-1',
                    isMine
                      ? 'border-emerald-500/40 bg-emerald-950/30'
                      : 'border-border/70 bg-secondary/35',
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <PlayerIdentityBadge
                      displayName={msg.displayName}
                      avatarUrl={msg.avatarUrl}
                      rankPoints={msg.rankPoints ?? 0}
                      isCurrentUser={isMine}
                      youLabel={t('common.you')}
                      size="sm"
                    />
                    <span className="text-[10px] text-muted-foreground font-mono shrink-0">
                      R{msg.roundNumber} • {formatMessageTime(msg.createdAt)}
                    </span>
                  </div>
                  <p className="text-xs sm:text-[13px] text-foreground break-words leading-snug pl-9">
                    {msg.text}
                  </p>
                </div>
              );
            })
          )}
        </div>

        <form
          onSubmit={form.handleSubmit(handleSubmit)}
          className="flex items-center gap-2 pt-1"
        >
          <Input
            aria-label={t('game.chatPlaceholder')}
            placeholder={t('game.chatPlaceholder')}
            maxLength={300}
            autoComplete="off"
            disabled={isSending}
            className="h-10 text-sm"
            {...registerInput(form.register('text'))}
          />
          <Button
            type="submit"
            size="icon"
            className="h-10 w-10 shrink-0"
            aria-label={t('game.chatSendBtn')}
            disabled={isSending || !watchedText.trim()}
          >
            <Send className="h-4 w-4" />
          </Button>
        </form>
      </CardContent>
    </Card>
  );
};
