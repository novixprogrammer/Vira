import { Check, Cloud, CloudOff, KeyRound, LogOut, Pencil, Plus } from 'lucide-react';
import { AIConfig, Channel, UserProfile } from '../types';
import { APP_VERSION, getProviderMeta, USER_AVATAR_PRESETS } from '../constants';
import { getSourceMeta } from '../utils/storage';
import { ChannelAvatar } from './ChannelAvatar';
import { PWAInstallButton } from './PWAInstallButton';

interface ProfileTabProps {
  profile: UserProfile;
  channels: Channel[];
  activeChannelId: string | null;
  aiConfig: AIConfig;
  isOnline: boolean;
  pendingSyncCount: number;
  onSelectChannel: (id: string) => void;
  onEditChannel: (id: string) => void;
  onCreateNew: () => void;
  onEditUserProfile: () => void;
  onOpenAISettings: () => void;
  onSignOut: () => void;
}

function maskKey(key: string): string {
  if (!key) return 'Не задан';
  if (key.length <= 10) return '••••••••';
  return `${key.slice(0, 6)}••••••${key.slice(-4)}`;
}

export function ProfileTab({
  profile,
  channels,
  activeChannelId,
  aiConfig,
  isOnline,
  pendingSyncCount,
  onSelectChannel,
  onEditChannel,
  onCreateNew,
  onEditUserProfile,
  onOpenAISettings,
  onSignOut,
}: ProfileTabProps) {
  const providerMeta = getProviderMeta(aiConfig.provider);
  const preset =
    USER_AVATAR_PRESETS.find((p) => p.emoji === profile.avatarEmoji) || USER_AVATAR_PRESETS[0];

  return (
    <div className="space-y-5 animate-fade-in">
      {/* User Profile Card */}
      <section className="p-4 sm:p-5 rounded-3xl bg-[#151B2B] border border-white/[0.08] space-y-4">
        <div className="flex items-center gap-4">
          <div
            className="w-16 h-16 rounded-full overflow-hidden border-2 border-white/20 flex items-center justify-center text-3xl shrink-0 shadow-lg"
            style={{ background: preset.gradient }}
          >
            {profile.avatarImage ? (
              <img
                src={profile.avatarImage}
                alt={profile.nickname}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <span>{profile.avatarEmoji || '🎬'}</span>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <h1 className="font-display font-bold text-xl text-white truncate">
              {profile.nickname || '@creator'}
            </h1>
            <div className="text-xs text-slate-400 truncate mt-0.5">
              {profile.email || 'Вход по логину и паролю'}
            </div>
            <div className="text-[11px] flex items-center gap-1.5 mt-1.5">
              {!isOnline ? (
                <>
                  <CloudOff className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span className="text-amber-300">
                    Офлайн — изменения сохраняются локально
                    {pendingSyncCount > 0 ? ` (${pendingSyncCount})` : ''}
                  </span>
                </>
              ) : pendingSyncCount > 0 ? (
                <>
                  <Cloud className="w-3.5 h-3.5 text-[#FFD600] shrink-0" />
                  <span className="text-[#FFD600]">
                    Ожидает синхронизации: {pendingSyncCount}
                  </span>
                </>
              ) : (
                <>
                  <Cloud className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span className="text-emerald-300">Синхронизировано с облаком</span>
                </>
              )}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onEditUserProfile}
          className="w-full min-h-[46px] px-4 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.12] text-sm font-semibold text-white inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
        >
          <Pencil className="w-4 h-4 text-[var(--accent)]" />
          <span>Редактировать ник, фото и пароль</span>
        </button>
      </section>

      {/* Channels section */}
      <section className="p-4 sm:p-5 rounded-3xl bg-[#151B2B] border border-white/[0.08] space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display font-bold text-lg text-white">Мои каналы</h2>
            <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
              {channels.length === 0
                ? 'Пока нет ни одного канала'
                : `${channels.length} в сетке · переключение в 1 клик`}
            </p>
          </div>
          <button
            type="button"
            onClick={onCreateNew}
            className="min-h-[42px] px-4 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] font-display font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 shrink-0 cursor-pointer hover:brightness-105 active:scale-[0.98]"
          >
            <Plus className="w-4 h-4 stroke-[2.6]" />
            <span>Новый канал</span>
          </button>
        </div>

        {channels.length === 0 ? (
          <div className="p-5 rounded-2xl bg-[#0B0F19] border border-white/[0.06] text-center text-sm text-slate-400">
            Нажмите «Новый канал», чтобы запустить разведку трендов и упаковать свой первый проект.
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06] -mx-1">
            {channels.map((ch) => {
              const isActive = ch.id === activeChannelId;
              return (
                <div
                  key={ch.id}
                  className={`flex items-center gap-2 px-2 py-2.5 rounded-2xl transition-colors ${
                    isActive ? 'bg-white/[0.05]' : 'hover:bg-white/[0.03]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectChannel(ch.id)}
                    className="flex-1 min-w-0 flex items-center gap-3 text-left cursor-pointer"
                  >
                    <ChannelAvatar channel={ch} size="md" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-semibold text-[15px] text-white truncate">
                          {ch.name}
                        </span>
                        {isActive && (
                          <Check className="w-4 h-4 shrink-0" style={{ color: ch.brandColor }} />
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
                    onClick={() => onEditChannel(ch.id)}
                    className="min-h-[44px] min-w-[44px] rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-slate-200 flex items-center justify-center shrink-0 cursor-pointer"
                    aria-label={`Редактировать ${ch.name}`}
                    title="Редактировать канал"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* AI Key settings */}
      <section className="p-4 sm:p-5 rounded-3xl bg-[#151B2B] border border-white/[0.08] space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display font-bold text-lg text-white">Ключ движка Vira AI</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Хранится в вашем профиле и используется напрямую с устройства
            </p>
          </div>
          <KeyRound className="w-5 h-5 text-[var(--accent)] shrink-0 mt-0.5" />
        </div>

        <div className="p-3.5 rounded-2xl bg-[#0B0F19] border border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0 space-y-0.5">
            <div className="font-semibold text-sm text-white">{providerMeta.name}</div>
            <div className="text-xs font-mono text-slate-400 truncate">
              {maskKey(aiConfig.apiKey)}
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenAISettings}
            className="min-h-[44px] px-4 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.12] text-sm font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            Сменить API-ключ
          </button>
        </div>
      </section>

      <div className="space-y-2.5">
        <PWAInstallButton />
        <button
          type="button"
          onClick={onSignOut}
          className="w-full min-h-[48px] px-4 rounded-2xl bg-rose-500/12 hover:bg-rose-500/20 border border-rose-500/25 text-rose-300 font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>Выйти из аккаунта</span>
        </button>

        <p className="pt-2 pb-1 text-center text-[11px] font-mono text-slate-500/90 tabular-nums select-none">
          Vira v{APP_VERSION}
        </p>
      </div>
    </div>
  );
}
