import { ChangeEvent, useRef, useState } from 'react';
import { Check, Loader2, Upload, X } from 'lucide-react';
import { UserProfile } from '../types';
import { USER_AVATAR_PRESETS } from '../constants';
import {
  compressAvatarFile,
  formatNicknameDisplay,
  hashPassword,
  normalizeNickname,
} from '../utils/storage';
import { isNicknameAvailable } from '../services/firebase';

interface UserProfileEditorModalProps {
  profile: UserProfile;
  onClose: () => void;
  onSave: (updated: UserProfile) => Promise<void>;
}

export function UserProfileEditorModal({
  profile,
  onClose,
  onSave,
}: UserProfileEditorModalProps) {
  const [nickname, setNickname] = useState(profile.nickname);
  const [newPassword, setNewPassword] = useState('');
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
    if (newPassword && newPassword.length < 6) {
      setError('Новый пароль должен содержать минимум 6 символов.');
      return;
    }

    setSaving(true);
    try {
      if (nickLower !== profile.nicknameLower) {
        const check = await isNicknameAvailable(nickLower, profile.uid);
        if (!check.available) {
          setError(`Никнейм @${nickLower} уже занят. Выберите другой.`);
          setSaving(false);
          return;
        }
      }

      const nextHash = newPassword ? await hashPassword(newPassword) : profile.passwordHash;
      await onSave({
        ...profile,
        nickname: formatNicknameDisplay(nickLower),
        nicknameLower: nickLower,
        avatarEmoji,
        avatarImage,
        passwordHash: nextHash,
        updatedAt: Date.now(),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось сохранить изменения.');
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm animate-fade-in p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Редактировать профиль пользователя"
    >
      <div
        className="w-full sm:max-w-lg bg-[#151B2B] border border-white/[0.1] rounded-t-3xl sm:rounded-3xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between gap-3 shrink-0">
          <h2 className="font-display font-bold text-lg text-white">Мой профиль Vira</h2>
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
          <div className="flex items-center gap-4">
            <div
              className="w-16 h-16 rounded-full overflow-hidden border-2 border-white/20 flex items-center justify-center text-3xl shrink-0"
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
            <div className="space-y-1.5 flex-1">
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
                  className="min-h-[42px] px-4 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.12] text-xs font-semibold text-white inline-flex items-center gap-2 cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  <span>Загрузить фото</span>
                </button>
                {avatarImage && (
                  <button
                    type="button"
                    onClick={() => setAvatarImage(undefined)}
                    className="min-h-[42px] px-3 rounded-xl text-xs text-slate-400 hover:text-white cursor-pointer"
                  >
                    Убрать
                  </button>
                )}
              </div>
              <p className="text-[11px] text-slate-500">Автосжатие: 250×250 px, JPEG (до 30 КБ)</p>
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
                  className={`p-2 rounded-xl border flex flex-col items-center gap-1 cursor-pointer ${
                    active ? 'border-[var(--accent)] bg-[var(--accent-soft)]' : 'border-white/[0.08] bg-[#0B0F19]'
                  }`}
                >
                  <div
                    className="w-10 h-10 rounded-full flex items-center justify-center text-xl"
                    style={{ background: preset.gradient }}
                  >
                    {preset.emoji}
                  </div>
                </button>
              );
            })}
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-400">Никнейм</span>
            <input
              type="text"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#0B0F19] border border-white/[0.12] text-sm font-mono text-white focus:outline-none focus:border-[var(--accent)]"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-400">
              Новый пароль (оставьте пустым, чтобы не менять)
            </span>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Минимум 6 символов"
              autoComplete="new-password"
              className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#0B0F19] border border-white/[0.12] text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-[var(--accent)]"
            />
          </label>

          {error && (
            <div className="p-3 rounded-xl bg-rose-500/12 border border-rose-500/30 text-xs text-rose-200">
              {error}
            </div>
          )}
        </div>

        <div className="p-4 border-t border-white/[0.08] bg-[#111625] flex gap-2 pb-safe shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[48px] px-5 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] text-sm font-semibold text-slate-200 cursor-pointer"
          >
            Отмена
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="flex-1 min-h-[48px] px-5 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-70"
          >
            {saving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Сохраняем…</span>
              </>
            ) : (
              <>
                <Check className="w-4 h-4 stroke-[2.5]" />
                <span>Сохранить профиль</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
