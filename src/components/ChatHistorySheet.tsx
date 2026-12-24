import { useState } from 'react';
import { Check, History, MessageSquareText, Plus, Trash2, X } from 'lucide-react';
import { Channel, ChatThread } from '../types';

interface ChatHistorySheetProps {
  isOpen: boolean;
  chats: ChatThread[];
  activeChatId: string | null;
  channels: Channel[];
  onClose: () => void;
  onSelectChat: (chatId: string) => void;
  onNewChat: () => void;
  onDeleteChat: (chatId: string) => void;
}

function formatChatDate(ts: number): string {
  if (!ts) return '';
  const date = new Date(ts);
  const now = new Date();
  const isToday =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    date.getDate() === yesterday.getDate() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getFullYear() === yesterday.getFullYear();

  const time = date.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  if (isToday) return `Сегодня, ${time}`;
  if (isYesterday) return `Вчера, ${time}`;
  return date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
}

export function ChatHistorySheet({
  isOpen,
  chats,
  activeChatId,
  channels,
  onClose,
  onSelectChat,
  onNewChat,
  onDeleteChat,
}: ChatHistorySheetProps) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleClose = () => {
    setConfirmDeleteId(null);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm animate-fade-in p-0 sm:p-4"
      onClick={handleClose}
      role="dialog"
      aria-modal="true"
      aria-label="История чатов"
    >
      <div
        className="w-full sm:max-w-md bg-[#151B2B] border border-white/[0.1] rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl animate-sheet-up max-h-[86vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile drag handle */}
        <div className="sm:hidden pt-3 pb-1 flex justify-center">
          <div className="w-10 h-1 rounded-full bg-white/20" />
        </div>

        <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <History className="w-5 h-5 text-[var(--accent)] shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display font-bold text-lg text-white truncate">История чатов</h2>
              <p className="text-xs text-slate-400 tabular-nums">
                {chats.length === 0
                  ? 'Сохранённых диалогов пока нет'
                  : `${chats.length} ${chats.length === 1 ? 'диалог' : chats.length < 5 ? 'диалога' : 'диалогов'} в облаке`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="w-10 h-10 rounded-full hover:bg-white/[0.08] flex items-center justify-center text-slate-400 hover:text-white cursor-pointer shrink-0"
            aria-label="Закрыть"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-3 border-b border-white/[0.06] bg-[#111625]/70 shrink-0">
          <button
            type="button"
            onClick={() => {
              setConfirmDeleteId(null);
              onNewChat();
              onClose();
            }}
            className="w-full min-h-[46px] px-4 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] font-display font-bold text-sm flex items-center justify-center gap-2 hover:brightness-105 active:scale-[0.98] transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[2.8]" />
            <span>Новый чат</span>
          </button>
        </div>

        <div className="overflow-y-auto flex-1 divide-y divide-white/[0.06]">
          {chats.length === 0 ? (
            <div className="px-6 py-12 text-center space-y-2.5">
              <div className="w-12 h-12 rounded-2xl bg-white/[0.05] mx-auto flex items-center justify-center text-slate-500">
                <MessageSquareText className="w-6 h-6" />
              </div>
              <p className="text-sm text-slate-400 leading-relaxed">
                Начните диалог с Vira — переписка сохранится автоматически и будет доступна на
                всех ваших устройствах.
              </p>
            </div>
          ) : (
            chats.map((chat) => {
              const isActive = chat.id === activeChatId;
              const isConfirming = confirmDeleteId === chat.id;
              const linkedChannel = chat.channelId
                ? channels.find((c) => c.id === chat.channelId)
                : null;

              return (
                <div
                  key={chat.id}
                  className={`flex items-center gap-2 px-3 py-2.5 transition-colors ${
                    isActive ? 'bg-white/[0.06]' : 'hover:bg-white/[0.03]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmDeleteId(null);
                      onSelectChat(chat.id);
                      onClose();
                    }}
                    className="flex-1 min-w-0 text-left px-2 py-1 space-y-1 cursor-pointer"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-semibold text-sm text-white truncate flex-1">
                        {chat.title || 'Новый диалог'}
                      </span>
                      {isActive && (
                        <Check className="w-4 h-4 shrink-0 text-[var(--accent)]" />
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-400 tabular-nums">
                      <span>{formatChatDate(chat.updatedAt || chat.createdAt)}</span>
                      <span aria-hidden="true" className="text-slate-600">·</span>
                      <span>{chat.messages.length} сообщ.</span>
                      {linkedChannel && (
                        <>
                          <span aria-hidden="true" className="text-slate-600">·</span>
                          <span className="font-mono text-slate-300/80 truncate max-w-[120px]">
                            {linkedChannel.handle}
                          </span>
                        </>
                      )}
                    </div>
                  </button>

                  {isConfirming ? (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteChat(chat.id);
                          setConfirmDeleteId(null);
                        }}
                        className="min-h-[38px] px-2.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-xs font-semibold text-rose-200 cursor-pointer"
                      >
                        Удалить
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        aria-label="Отменить удаление"
                        className="w-9 h-9 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] flex items-center justify-center text-slate-300 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(chat.id)}
                      aria-label={`Удалить чат «${chat.title}»`}
                      title="Удалить чат"
                      className="min-h-[42px] min-w-[42px] rounded-xl bg-white/[0.04] hover:bg-rose-500/15 text-slate-400 hover:text-rose-300 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
