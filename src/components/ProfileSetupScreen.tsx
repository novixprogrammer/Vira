import { ChangeEvent, useRef, useState } from 'react';
import { Check, Loader2, LogOut, Upload } from 'lucide-react';
import { UserProfile } from '../types';
import { USER_AVATAR_PRESETS } from '../constants';
import {
  compressAvatarFile,
  formatNicknameDisplay,
  hashPassword,
  normalizeNickname,
} from '../utils/storage';
import { isNicknameAvailable } from '../services/firebase';
import { ViraLogo } from './ViraLogo';

interface ProfileSetupScreenProps {
  profile: UserProfile;
  onComplete: (completed: UserProfile) => Promise<void>;
  onSignOut: () => void;
}

export function ProfileSetupScreen({
  profile,
  onComplete,
  onSignOut,
}: ProfileSetupScreenProps) {
  const [nickname, setNickname] = useState(profile.nickname || '');
  const [password, setPassword] = useState('');
  const [avatarEmoji, setAvatarEmoji] = useState(profile.avatarEmoji || '🧑‍🚀');
  const [avatarImage, setAvatarImage] = useState<string | undefined>(profile.avatarImage);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement | null>(null);

  const selectedPreset = USER_AVATAR_PRESETS.find((p) => p.emoji === avatarEmoji) || USER_AVATAR_PRESETS[0];

  const handlePhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    try {
      const compressed = await compressAvatarFile(file);
      setAvatarImage(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось обработать фото.');
    }
    e.target.value = '';
  };

  const handleSave = async () => {
    setError('');
    const nickLower = normalizeNickname(nickname);
    if (nickLower.length < 3) {
      setError('Никнейм должен содержать минимум 3 латинских символа или цифры.');
      return;
    }
    if (!profile.passwordHash && password && password.length < 6) {
      setError('Пароль должен содержать минимум 6 символов (или оставьте поле пустым).');
      return;
    }

    setSaving(true);
    try {
      const check = await isNicknameAvailable(nickLower, profile.uid);
      if (!check.available) {
        setError(`Никнейм @${nickLower} уже занят. Выберите другой.`);
        setSaving(false);
        return;
      }

      const nextHash =
        password.length >= 6 ? await hashPassword(password) : profile.passwordHash;

      await onComplete({
        ...profile,
        nickname: formatNicknameDisplay(nickLower),
        nicknameLower: nickLower,
        avatarEmoji,
        avatarImage,
        passwordHash: nextHash,
        profileComplete: true,
        updatedAt: Date.now(),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось сохранить профиль.');
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0F19] text-[#F1F5F9] flex flex-col items-center justify-center px-4 py-8">
      <div className="w-full max-w-lg space-y-6">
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

        <div className="p-5 sm:p-6 rounded-3xl bg-[#151B2B] border border-white/[0.09] space-y-6 shadow-2xl">
          <div className="space-y-1">
            <h1 className="font-display font-bold text-2xl text-white tracking-tight">
              Создание профиля Vira
            </h1>
            <p className="text-sm text-slate-400">
              Задайте никнейм, аватар и пароль — профиль синхронизируется с облаком.
            </p>
          </div>

          {/* Avatar preview & upload */}
          <div className="space-y-3">
            <div className="flex items-center gap-4">
              <div
                className="w-20 h-20 rounded-full overflow-hidden border-2 border-white/20 flex items-center justify-center text-4xl shrink-0 shadow-lg"
                style={{ background: selectedPreset.gradient }}
              >
                {avatarImage ? (
                  <img
                    src={avatarImage}
                    alt="Аватар"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span>{avatarEmoji}</span>
                )}
              </div>

              <div className="space-y-2 flex-1 min-w-0">
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="min-h-[44px] px-4 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.12] text-sm font-semibold text-white inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Upload className="w-4 h-4" />
                    <span>Загрузить фото</span>
                  </button>
                  {avatarImage && (
                    <button
                      type="button"
                      onClick={() => setAvatarImage(undefined)}
                      className="min-h-[44px] px-3 rounded-xl text-xs text-slate-400 hover:text-white cursor-pointer"
                    >
                      Убрать
                    </button>
                  )}
                </div>
                <p className="text-xs text-slate-400">
                  Автосжатие до 250×250 px (JPEG, до 30 КБ) для мгновенной синхронизации.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2">
              {USER_AVATAR_PRESETS.map((preset) => {
                const active = !avatarImage && avatarEmoji === preset.emoji;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setAvatarEmoji(preset.emoji);
                      setAvatarImage(undefined);
                    }}
                    className={`p-2 rounded-2xl border flex flex-col items-center gap-1 cursor-pointer transition-all ${
                      active
                        ? 'border-[#FFD600] bg-[#FFD600]/10 scale-[1.03]'
                        : 'border-white/[0.08] bg-[#0B0F19] hover:border-white/20'
                    }`}
                  >
                    <div
                      className="w-11 h-11 rounded-full flex items-center justify-center text-2xl shadow"
                      style={{ background: preset.gradient }}
                    >
                      {preset.emoji}
                    </div>
                    <span className="text-[10px] font-medium text-slate-300 truncate max-w-full">
                      {preset.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-400">Ваш никнейм</span>
              <input
                type="text"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="@creator"
                autoCapitalize="none"
                className="w-full min-h-[48px] px-4 rounded-2xl bg-[#0B0F19] border border-white/[0.12] text-sm font-mono text-white placeholder:text-slate-600 focus:outline-none focus:border-[#FFD600]"
              />
            </label>

            {!profile.passwordHash && (
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-400">
                  Пароль для входа с других устройств (по желанию)
                </span>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Минимум 6 символов"
                  autoComplete="new-password"
                  className="w-full min-h-[48px] px-4 rounded-2xl bg-[#0B0F19] border border-white/[0.12] text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-[#FFD600]"
                />
              </label>
            )}
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-500/12 border border-rose-500/30 text-xs text-rose-200 leading-relaxed">
              {error}
            </div>
          )}

          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="w-full min-h-[52px] px-5 rounded-2xl text-[#0B0F19] font-display font-bold text-[15px] flex items-center justify-center gap-2 hover:brightness-105 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-70"
            style={{
              background: 'linear-gradient(135deg, #FF2E7E 0%, #FF7A2F 55%, #FFD600 100%)',
            }}
          >
            {saving ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>Сохраняем профиль…</span>
              </>
            ) : (
              <>
                <Check className="w-5 h-5 stroke-[2.5]" />
                <span>Сохранить и продолжить</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
