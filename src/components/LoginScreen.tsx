import { useState } from 'react';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { ViraLogo } from './ViraLogo';
import { PWAInstallButton } from './PWAInstallButton';
import {
  findUserByNickname,
  formatAuthError,
  isNicknameAvailable,
  signInWithGoogle,
} from '../services/firebase';
import {
  formatNicknameDisplay,
  generateUserId,
  hashPassword,
  normalizeNickname,
  verifyPassword,
} from '../utils/storage';
import { UserProfile } from '../types';

interface LoginScreenProps {
  onPasswordAuthSuccess: (profile: UserProfile, isNewRegistration: boolean) => void;
}

export function LoginScreen({ onPasswordAuthSuccess }: LoginScreenProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [nickname, setNickname] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [formLoading, setFormLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState('');

  const handlePasswordSubmit = async () => {
    setError('');
    const nickLower = normalizeNickname(nickname);
    if (nickLower.length < 3) {
      setError('Никнейм должен содержать минимум 3 латинских символа или цифры (например: @creator).');
      return;
    }
    if (password.length < 6) {
      setError('Пароль должен содержать минимум 6 символов.');
      return;
    }

    setFormLoading(true);
    try {
      if (mode === 'register') {
        const check = await isNicknameAvailable(nickLower);
        if (!check.available) {
          setError(`Никнейм @${nickLower} уже занят. Выберите другой.`);
          setFormLoading(false);
          return;
        }
        const passwordHash = await hashPassword(password);
        const now = Date.now();
        const newProfile: UserProfile = {
          uid: generateUserId(),
          nickname: formatNicknameDisplay(nickLower),
          nicknameLower: nickLower,
          avatarEmoji: '🎬',
          authMethod: 'password',
          passwordHash,
          profileComplete: false, // Proceed to profile avatar customization screen
          createdAt: now,
          updatedAt: now,
        };
        onPasswordAuthSuccess(newProfile, true);
      } else {
        const existing = await findUserByNickname(nickLower);
        if (!existing) {
          setError(`Аккаунт @${nickLower} не найден. Переключитесь на «Регистрация».`);
          setFormLoading(false);
          return;
        }
        if (!existing.passwordHash) {
          setError('Этот аккаунт создан через Google. Нажмите «Войти через Google» ниже.');
          setFormLoading(false);
          return;
        }
        const valid = await verifyPassword(password, existing.passwordHash);
        if (!valid) {
          setError('Неверный пароль. Попробуйте ещё раз.');
          setFormLoading(false);
          return;
        }
        onPasswordAuthSuccess(existing, false);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? `Ошибка входа: ${err.message}`
          : 'Не удалось связаться с базой данных. Проверьте интернет.'
      );
      setFormLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError('');
    setGoogleLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(formatAuthError(err));
      setGoogleLoading(false);
    }
  };

  const busy = formLoading || googleLoading;

  return (
    <div className="min-h-screen bg-[#0B0F19] text-[#F1F5F9] flex flex-col items-center justify-center px-4 py-8 relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -top-40 left-1/2 -translate-x-1/2 w-[560px] h-[560px] rounded-full opacity-20 blur-3xl"
        style={{
          background: 'radial-gradient(circle, #FF2E7E 0%, #FF7A2F 45%, transparent 72%)',
        }}
      />

      <div className="w-full max-w-md relative z-10 space-y-6">
        <div className="flex flex-col items-center text-center space-y-3">
          <ViraLogo
            size="lg"
            showWordmark={true}
            showSubtitle={true}
            className="flex-col gap-3 [&>div:last-child]:text-center"
          />
          <p className="text-sm text-slate-300 leading-relaxed max-w-sm">
            Студия коротких вертикальных видео с личным облачным профилем и встроенным продюсером
            Vira AI.
          </p>
        </div>

        <div className="p-5 sm:p-6 rounded-3xl bg-[#151B2B]/95 backdrop-blur-md border border-white/[0.09] space-y-5 shadow-2xl">
          {/* Segmented mode switch */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-[#0B0F19] border border-white/[0.08]">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`min-h-[42px] rounded-xl text-sm font-semibold transition-all cursor-pointer ${
                mode === 'login'
                  ? 'bg-white/[0.12] text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Вход
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError('');
              }}
              className={`min-h-[42px] rounded-xl text-sm font-semibold transition-all cursor-pointer ${
                mode === 'register'
                  ? 'bg-white/[0.12] text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Создать аккаунт
            </button>
          </div>

          {/* Nickname + Password form */}
          <div className="space-y-3.5">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-400">Никнейм</span>
              <input
                type="text"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !busy) handlePasswordSubmit();
                }}
                placeholder="@creator"
                autoCapitalize="none"
                autoComplete="username"
                className="w-full min-h-[48px] px-4 rounded-2xl bg-[#0B0F19] border border-white/[0.12] text-sm font-mono text-white placeholder:text-slate-600 focus:outline-none focus:border-[#FFD600]"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-400">Пароль</span>
              <div className="relative">
                <input
                  type={showPass ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !busy) handlePasswordSubmit();
                  }}
                  placeholder={mode === 'register' ? 'Минимум 6 символов' : 'Ваш пароль'}
                  autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                  className="w-full min-h-[48px] pl-4 pr-11 rounded-2xl bg-[#0B0F19] border border-white/[0.12] text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-[#FFD600]"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-lg hover:bg-white/[0.08] flex items-center justify-center text-slate-400 hover:text-white cursor-pointer"
                  aria-label={showPass ? 'Скрыть пароль' : 'Показать пароль'}
                >
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </label>

            {error && (
              <div className="p-3 rounded-xl bg-rose-500/12 border border-rose-500/30 text-xs text-rose-200 leading-relaxed">
                {error}
              </div>
            )}

            <button
              type="button"
              onClick={handlePasswordSubmit}
              disabled={busy}
              className="w-full min-h-[50px] px-5 rounded-2xl text-[#0B0F19] font-display font-bold text-[15px] flex items-center justify-center gap-2 hover:brightness-105 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-70"
              style={{
                background: 'linear-gradient(135deg, #FF2E7E 0%, #FF7A2F 55%, #FFD600 100%)',
              }}
            >
              {formLoading ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>{mode === 'register' ? 'Создаём аккаунт…' : 'Входим…'}</span>
                </>
              ) : (
                <span>
                  {mode === 'register' ? 'Зарегистрироваться' : 'Войти по логину и паролю'}
                </span>
              )}
            </button>
          </div>

          <div className="flex items-center gap-3 text-[11px] text-slate-500">
            <div className="h-px bg-white/[0.08] flex-1" />
            <span>или</span>
            <div className="h-px bg-white/[0.08] flex-1" />
          </div>

          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={busy}
            className="w-full min-h-[50px] px-5 rounded-2xl bg-white hover:bg-slate-100 text-[#0B0F19] font-display font-bold text-sm flex items-center justify-center gap-3 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-70"
          >
            {googleLoading ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin text-[#0B0F19]" />
                <span>Подключаем Google…</span>
              </>
            ) : (
              <>
                <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                </svg>
                <span>Войти через Google</span>
              </>
            )}
          </button>
        </div>

        <PWAInstallButton />

        <p className="text-center text-xs text-slate-500">
          Vira · AI Short Video &amp; Reels Studio
        </p>
      </div>
    </div>
  );
}
