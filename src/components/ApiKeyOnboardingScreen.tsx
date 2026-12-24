import { LogOut } from 'lucide-react';
import { AIConfig, UserProfile } from '../types';
import { ViraLogo } from './ViraLogo';
import { AIProviderForm } from './AIProviderForm';

interface ApiKeyOnboardingScreenProps {
  profile: UserProfile;
  initialConfig?: AIConfig;
  onConfigVerified: (config: AIConfig) => Promise<void>;
  onSignOut: () => void;
}

export function ApiKeyOnboardingScreen({
  profile,
  initialConfig,
  onConfigVerified,
  onSignOut,
}: ApiKeyOnboardingScreenProps) {
  return (
    <div className="min-h-screen bg-[#0B0F19] text-[#F1F5F9] flex flex-col items-center justify-center px-4 py-8 relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -top-36 left-1/2 -translate-x-1/2 w-[520px] h-[520px] rounded-full opacity-15 blur-3xl"
        style={{
          background: 'radial-gradient(circle, #FF2E7E 0%, #FFD600 60%, transparent 75%)',
        }}
      />

      <div className="w-full max-w-lg relative z-10 space-y-6">
        <div className="flex items-center justify-between gap-3">
          <ViraLogo size="sm" showWordmark={true} showSubtitle={true} />
          <button
            type="button"
            onClick={onSignOut}
            className="min-h-[40px] px-3 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-xs font-medium text-slate-300 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Выйти</span>
          </button>
        </div>

        <div className="p-5 sm:p-6 rounded-3xl bg-[#151B2B] border border-white/[0.09] space-y-5 shadow-2xl">
          <div className="space-y-1.5">
            <div className="text-xs text-slate-400">
              Привет, {profile.nickname || 'автор'}
            </div>
            <h1 className="font-display font-bold text-2xl text-white tracking-tight">
              Подключите движок Vira AI
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              Вставьте свой личный бесплатный ключ — после этого Vira AI будет работать напрямую
              с вашего устройства для разведки трендов, чата и сценариев.
            </p>
          </div>

          <AIProviderForm
            initialConfig={initialConfig}
            submitLabel="Проверить и запустить Vira"
            submitVariant="gradient"
            showSteps={true}
            onSuccess={onConfigVerified}
          />
        </div>
      </div>
    </div>
  );
}
