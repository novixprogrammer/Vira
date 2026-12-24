import { Check, Pencil, Plus, X } from 'lucide-react';
import { Channel } from '../types';
import { ChannelAvatar } from './ChannelAvatar';
import { getSourceMeta } from '../utils/storage';

interface AccountSwitcherSheetProps {
  isOpen: boolean;
  channels: Channel[];
  activeChannelId: string;
  onClose: () => void;
  onSelectChannel: (id: string) => void;
  onEditChannel: (id: string) => void;
  onCreateNew: () => void;
}

export function AccountSwitcherSheet({
  isOpen,
  channels,
  activeChannelId,
  onClose,
  onSelectChannel,
  onEditChannel,
  onCreateNew,
}: AccountSwitcherSheetProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm animate-fade-in p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Переключение аккаунтов"
    >
      <div
        className="w-full sm:max-w-md bg-[#151B2B] border border-white/[0.1] rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl animate-sheet-up max-h-[85vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile drag handle */}
        <div className="sm:hidden pt-3 pb-1 flex justify-center">
          <div className="w-10 h-1 rounded-full bg-white/20" />
        </div>

        <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display font-bold text-lg text-white">Ваши каналы</h2>
            <p className="text-xs text-slate-400 tabular-nums">
              Переключение в 1 клик · {channels.length} в сетке
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-full hover:bg-white/[0.08] flex items-center justify-center text-slate-400 hover:text-white cursor-pointer"
            aria-label="Закрыть"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto divide-y divide-white/[0.06] flex-1">
          {channels.map((ch) => {
            const isActive = ch.id === activeChannelId;
            return (
              <div
                key={ch.id}
                className={`flex items-center gap-2 px-4 py-2.5 transition-colors ${
                  isActive ? 'bg-white/[0.05]' : 'hover:bg-white/[0.03]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    onSelectChannel(ch.id);
                    onClose();
                  }}
                  className="flex-1 min-w-0 flex items-center gap-3 text-left py-1 cursor-pointer"
                >
                  <ChannelAvatar channel={ch} size="md" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-semibold text-[15px] text-white truncate">
                        {ch.name}
                      </span>
                      {isActive && (
                        <Check
                          className="w-4 h-4 shrink-0"
                          style={{ color: ch.brandColor }}
                        />
                      )}
                    </div>
                    <div className="text-xs font-mono text-slate-400 truncate">
                      {ch.handle}
                      <span className="mx-1.5 text-slate-600">·</span>
                      <span className="font-sans">
                        {ch.sources.map((s) => getSourceMeta(s).shortLabel).join(' ')}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 truncate mt-0.5">{ch.niche}</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onEditChannel(ch.id);
                  }}
                  className="min-h-[44px] min-w-[44px] rounded-xl bg-white/[0.05] hover:bg-white/[0.11] text-slate-300 hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
                  aria-label={`Редактировать ${ch.name}`}
                  title="Редактировать профиль"
                >
                  <Pencil className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </div>

        <div className="p-4 border-t border-white/[0.08] bg-[#111625] pb-safe">
          <button
            type="button"
            onClick={() => {
              onClose();
              onCreateNew();
            }}
            className="w-full min-h-[48px] px-4 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] font-display font-bold text-sm flex items-center justify-center gap-2 hover:brightness-105 active:scale-[0.98] transition-all cursor-pointer"
          >
            <Plus className="w-5 h-5 stroke-[2.5]" />
            <span>Запустить новый аккаунт</span>
          </button>
        </div>
      </div>
    </div>
  );
}
