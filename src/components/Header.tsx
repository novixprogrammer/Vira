import { ChevronDown, Plus, Settings2 } from 'lucide-react';
import { Channel, UserProfile } from '../types';
import { USER_AVATAR_PRESETS } from '../constants';
import { getSourceMeta } from '../utils/storage';
import { ChannelAvatar } from './ChannelAvatar';
import { ViraLogo } from './ViraLogo';

interface HeaderProps {
  channel: Channel | null;
  channelCount: number;
  userProfile: UserProfile;
  onOpenSwitcher: () => void;
  onOpenEditor: () => void;
  onCreateFirstChannel: () => void;
  onOpenProfileTab: () => void;
}

export function Header({
  channel,
  channelCount,
  userProfile,
  onOpenSwitcher,
  onOpenEditor,
  onCreateFirstChannel,
  onOpenProfileTab,
}: HeaderProps) {
  const sourceLabels = channel
    ? channel.sources.slice(0, 3).map((d) => getSourceMeta(d).shortLabel)
    : [];
  const extraCount = channel ? Math.max(0, channel.sources.length - 3) : 0;
  const userPreset =
    USER_AVATAR_PRESETS.find((p) => p.emoji === userProfile.avatarEmoji) || USER_AVATAR_PRESETS[0];

  return (
    <header className="sticky top-0 z-30 bg-[#0B0F19]/90 backdrop-blur-md border-b border-white/[0.08] pt-safe">
      <div className="max-w-6xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-2 sm:gap-4">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <div className={`${channel ? 'hidden md:flex pr-3 border-r border-white/[0.09]' : 'flex'} items-center shrink-0`}>
            <ViraLogo size="sm" showWordmark={true} showSubtitle={false} />
          </div>

          {channel ? (
            <button
              type="button"
              onClick={onOpenSwitcher}
              className="min-w-0 flex items-center gap-2.5 py-1 pr-2 rounded-2xl hover:bg-white/[0.05] active:scale-[0.99] transition-all cursor-pointer text-left min-h-[44px]"
              aria-label="Переключить канал"
            >
              <ChannelAvatar channel={channel} size="sm" />
              <div className="min-w-0">
                <div className="flex items-center gap-1 min-w-0">
                  <span className="font-display font-bold text-[15px] text-white truncate max-w-[140px] sm:max-w-[240px]">
                    {channel.name}
                  </span>
                  <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                </div>
                <div className="flex items-center gap-1.5 text-[11px] text-slate-400 min-w-0">
                  <span className="truncate font-mono text-slate-300/90 max-w-[115px] sm:max-w-none">
                    {channel.handle}
                  </span>
                  {sourceLabels.length > 0 && (
                    <>
                      <span aria-hidden="true" className="text-slate-600">·</span>
                      <span className="font-mono text-[10px] font-semibold tracking-wide text-[var(--accent)] shrink-0">
                        {sourceLabels.join(' ')}
                        {extraCount > 0 ? ` +${extraCount}` : ''}
                      </span>
                    </>
                  )}
                  {channelCount > 1 && (
                    <>
                      <span aria-hidden="true" className="hidden sm:inline text-slate-600">·</span>
                      <span className="hidden sm:inline shrink-0 tabular-nums">{channelCount} акк.</span>
                    </>
                  )}
                </div>
              </div>
            </button>
          ) : (
            <button
              type="button"
              onClick={onCreateFirstChannel}
              className="min-h-[38px] px-3 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.1] text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-[#FFD600]" />
              <span>Первый канал</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {channel && (
            <button
              type="button"
              onClick={onOpenEditor}
              className="min-h-[44px] min-w-[44px] px-2 sm:px-3.5 rounded-xl bg-[#151B2B] hover:bg-[#1E273D] border border-white/[0.1] text-slate-200 flex items-center justify-center gap-2 shrink-0 transition-colors cursor-pointer"
              aria-label="Редактировать канал"
              title="Редактировать канал"
            >
              <Settings2 className="w-4 h-4" />
              <span className="hidden sm:inline text-xs font-semibold whitespace-nowrap">Канал</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenProfileTab}
            className="min-h-[44px] min-w-[44px] rounded-xl bg-[#151B2B] hover:bg-[#1E273D] border border-white/[0.1] flex items-center justify-center overflow-hidden shrink-0 transition-colors cursor-pointer"
            aria-label="Мой профиль Vira"
            title={userProfile.nickname}
          >
            {userProfile.avatarImage ? (
              <img
                src={userProfile.avatarImage}
                alt={userProfile.nickname}
                referrerPolicy="no-referrer"
                className="w-7 h-7 rounded-full object-cover"
              />
            ) : (
              <div
                className="w-7 h-7 rounded-full flex items-center justify-center text-sm"
                style={{ background: userPreset.gradient }}
              >
                {userProfile.avatarEmoji || '🎬'}
              </div>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
