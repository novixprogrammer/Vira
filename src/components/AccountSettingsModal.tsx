import { LogOut, X } from 'lucide-react';
import { AIConfig, UserProfile } from '../types';
import { AIProviderForm } from './AIProviderForm';

interface AccountSettingsModalProps {
  profile: UserProfile;
  aiConfig: AIConfig;
  onClose: () => void;
  onUpdateAIConfig: (next: AIConfig) => Promise<void>;
  onSignOut: () => void;
}

export function AccountSettingsModal({
  profile,
  aiConfig,
  onClose,
  onUpdateAIConfig,
  onSignOut,
}: AccountSettingsModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm animate-fade-in p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Настройки ключа Vira AI"
    >
      <div
        className="w-full sm:max-w-lg bg-[#151B2B] border border-white/[0.1] rounded-t-3xl sm:rounded-3xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between gap-3 shrink-0">
          <div>
            <h2 className="font-display font-bold text-lg text-white">Ключ Vira AI</h2>
            <p className="text-xs text-slate-400">{profile.nickname}</p>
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

        <div className="p-5 space-y-5 overflow-y-auto flex-1">
          <AIProviderForm
            initialConfig={aiConfig}
            submitLabel="Проверить и сохранить ключ"
            submitVariant="accent"
            showSteps={false}
            onSuccess={async (next) => {
              await onUpdateAIConfig(next);
            }}
          />
        </div>

        <div className="p-4 border-t border-white/[0.08] bg-[#111625] pb-safe shrink-0">
          <button
            type="button"
            onClick={() => {
              onClose();
              onSignOut();
            }}
            className="w-full min-h-[46px] px-4 rounded-xl bg-rose-500/12 hover:bg-rose-500/20 border border-rose-500/25 text-rose-300 font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Выйти из аккаунта</span>
          </button>
        </div>
      </div>
    </div>
  );
}
