import { useState, useRef, ChangeEvent } from 'react';
import {
  ArrowLeft,
  Check,
  ExternalLink,
  Loader2,
  Radar,
  Upload,
  X,
} from 'lucide-react';
import { Channel, DurationOption, ScoutChannelResult } from '../types';
import {
  BRAND_COLOR_SWATCHES,
  DURATION_OPTIONS,
  EMOJI_PALETTE,
  LANGUAGE_OPTIONS,
  NICHE_EXAMPLES,
} from '../constants';
import {
  compressAvatarFile,
  formatHandle,
  parseCustomDomains,
} from '../utils/storage';
import { scoutChannelDirect } from '../services/ai';
import { SourceSelector } from './SourceSelector';
import { CopyButton } from './CopyButton';
import { ChannelAvatar } from './ChannelAvatar';

interface ChannelWizardModalProps {
  onClose: () => void;
  onSaveChannel: (channel: Channel) => void;
}

export function ChannelWizardModal({ onClose, onSaveChannel }: ChannelWizardModalProps) {
  const [step, setStep] = useState<'input' | 'review'>('input');

  // Step 1 inputs
  const [niche, setNiche] = useState('');
  const [language, setLanguage] = useState('Русский');
  const [sources, setSources] = useState<string[]>(['tiktok.com', 'youtube.com', 'reddit.com']);
  const [customSourceInput, setCustomSourceInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [retryStatus, setRetryStatus] = useState<string | null>(null);
  const [error, setError] = useState('');

  // Step 2 results & editable packaging
  const [scoutResult, setScoutResult] = useState<ScoutChannelResult | null>(null);
  const [selectedNameIdx, setSelectedNameIdx] = useState(0);
  const [name, setName] = useState('');
  const [handle, setHandle] = useState('');
  const [bio, setBio] = useState('');
  const [duration, setDuration] = useState<DurationOption>('6-8');
  const [visualStyle, setVisualStyle] = useState('');
  const [brandColor, setBrandColor] = useState('#FFD600');
  const [avatarEmoji, setAvatarEmoji] = useState('🔥');
  const [avatarImage, setAvatarImage] = useState<string | undefined>(undefined);
  const [uploadError, setUploadError] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleRunScout = async () => {
    const trimmedNiche = niche.trim();
    if (trimmedNiche.length < 3) {
      setError('Введите идею или нишу канала (например: «страшные факты о космосе»).');
      return;
    }
    const pendingDomains = parseCustomDomains(customSourceInput);
    const mergedSources = Array.from(new Set([...sources, ...pendingDomains]));
    if (mergedSources.length === 0) {
      setError('Выберите хотя бы один сайт-источник для разведки.');
      return;
    }
    setSources(mergedSources);
    setCustomSourceInput('');
    setError('');
    setRetryStatus(null);
    setLoading(true);

    try {
      const result = await scoutChannelDirect({
        niche: trimmedNiche,
        language,
        sources: mergedSources,
        onStatus: setRetryStatus,
      });
      setScoutResult(result);
      setSelectedNameIdx(0);
      const first = result.nameOptions[0];
      setName(first?.name || trimmedNiche.slice(0, 28));
      setHandle(first?.handle || '@new.channel');
      setBio(result.bio || '');
      setDuration(result.recommended.duration || '6-8');
      setVisualStyle(result.recommended.visualStyle || '');
      setBrandColor(result.recommended.brandColor || '#FFD600');
      setAvatarEmoji(result.recommended.avatarEmoji || '🎬');
      setStep('review');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось провести разведку.');
    } finally {
      setLoading(false);
      setRetryStatus(null);
    }
  };

  const handlePickOption = (idx: number) => {
    if (!scoutResult) return;
    const opt = scoutResult.nameOptions[idx];
    if (!opt) return;
    setSelectedNameIdx(idx);
    setName(opt.name);
    setHandle(opt.handle);
  };

  const handlePhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError('');
    try {
      const compressed = await compressAvatarFile(file);
      setAvatarImage(compressed);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Не удалось загрузить фото.');
    }
    e.target.value = '';
  };

  const handleSave = () => {
    const newChannel: Channel = {
      id: `ch-${Date.now()}`,
      name: name.trim() || niche.trim().slice(0, 28) || 'Новый канал',
      handle: formatHandle(handle),
      avatarEmoji: avatarEmoji || '🎬',
      avatarImage,
      niche: niche.trim(),
      bio: bio.trim(),
      language,
      sources,
      brandColor: /^#[0-9a-fA-F]{6}$/.test(brandColor) ? brandColor.toUpperCase() : '#FFD600',
      defaultDuration: duration,
      visualStyle: visualStyle.trim(),
      createdAt: Date.now(),
    };
    onSaveChannel(newChannel);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm animate-fade-in p-0 sm:p-4"
      onClick={loading ? undefined : onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Запуск нового аккаунта"
    >
      <div
        className="w-full sm:max-w-2xl bg-[#151B2B] border border-white/[0.1] rounded-t-3xl sm:rounded-3xl max-h-[94vh] flex flex-col overflow-hidden shadow-2xl animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            {step === 'review' && (
              <button
                type="button"
                onClick={() => setStep('input')}
                className="w-9 h-9 rounded-full hover:bg-white/[0.08] flex items-center justify-center text-slate-300 cursor-pointer shrink-0"
                aria-label="Назад к параметрам"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            )}
            <div className="min-w-0">
              <h2 className="font-display font-bold text-lg text-white truncate">
                {step === 'input' ? 'Новый аккаунт + разведка' : 'Упаковка канала готова'}
              </h2>
              <p className="text-xs text-slate-400">
                {step === 'input'
                  ? 'Шаг 1 из 2 · Выберите нишу и сайты-источники'
                  : 'Шаг 2 из 2 · Отредактируйте детали и сохраните'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="w-10 h-10 rounded-full hover:bg-white/[0.08] flex items-center justify-center text-slate-400 hover:text-white cursor-pointer disabled:opacity-40"
            aria-label="Закрыть"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-5 space-y-6 flex-1">
          {step === 'input' ? (
            <>
              <div className="space-y-2.5">
                <label className="block text-sm font-medium text-slate-200">
                  Идея или ниша канала
                </label>
                <textarea
                  value={niche}
                  onChange={(e) => setNiche(e.target.value)}
                  rows={2}
                  placeholder="Например: страшные факты о космосе, лайфхаки для авто, психология отношений"
                  className="w-full px-4 py-3 rounded-2xl bg-[#0B0F19] border border-white/[0.1] text-base text-white placeholder:text-slate-500 focus:outline-none focus:border-[var(--accent)] resize-none"
                />
                <div className="flex flex-wrap gap-2">
                  {NICHE_EXAMPLES.map((ex) => (
                    <button
                      key={ex}
                      type="button"
                      onClick={() => setNiche(ex)}
                      className="min-h-[34px] px-3 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-xs text-slate-300 hover:text-white cursor-pointer transition-colors"
                    >
                      {ex}
                    </button>
                  ))}
                </div>
              </div>

              <label className="block space-y-1.5">
                <span className="text-sm font-medium text-slate-200">Язык контента</span>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0B0F19] border border-white/[0.1] text-sm text-white focus:outline-none focus:border-[var(--accent)]"
                >
                  {LANGUAGE_OPTIONS.map((lang) => (
                    <option key={lang} value={lang}>
                      {lang}
                    </option>
                  ))}
                </select>
              </label>

              <SourceSelector
                sources={sources}
                onChange={setSources}
                customInput={customSourceInput}
                onCustomInputChange={setCustomSourceInput}
              />

              {error && (
                <div className="p-3.5 rounded-xl bg-rose-500/12 border border-rose-500/30 text-sm text-rose-200">
                  {error}
                </div>
              )}
            </>
          ) : (
            scoutResult && (
              <>
                {/* 1. Viral formats */}
                <section className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display font-bold text-base text-white">
                      1. Виральные форматы и триггеры удержания
                    </h3>
                    <span className="text-xs text-slate-400 tabular-nums shrink-0">
                      {scoutResult.viralFormats.length} найдено
                    </span>
                  </div>

                  <div className="space-y-3">
                    {scoutResult.viralFormats.map((fmt, idx) => {
                      const copyPayload = `${fmt.title} (${fmt.platform})\nТриггер: ${fmt.retentionTrigger}\nХук: ${fmt.hookExample}`;
                      return (
                        <div
                          key={`${fmt.title}-${idx}`}
                          className="p-4 rounded-2xl bg-[#0B0F19] border border-white/[0.08] space-y-2.5"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="text-xs font-mono text-[var(--accent)] mb-1">
                                {fmt.platform}
                              </div>
                              <div className="font-semibold text-sm text-white leading-snug">
                                {fmt.title}
                              </div>
                            </div>
                            <CopyButton text={copyPayload} label="Скопировать" />
                          </div>
                          <p className="text-xs text-slate-300 leading-relaxed">
                            <span className="text-slate-500">Удержание: </span>
                            {fmt.retentionTrigger}
                          </p>
                          <p className="text-xs text-slate-200 bg-white/[0.04] rounded-xl px-3 py-2 leading-relaxed">
                            <span className="text-slate-400">Хук 0–1.5 сек: </span>«{fmt.hookExample}»
                          </p>
                        </div>
                      );
                    })}
                  </div>

                  {scoutResult.citations.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      <div className="text-xs text-slate-500">Источники из поиска:</div>
                      <div className="flex flex-wrap gap-x-4 gap-y-1">
                        {scoutResult.citations.slice(0, 5).map((c) => (
                          <a
                            key={c.url}
                            href={c.url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-[var(--accent)] underline decoration-white/20 underline-offset-2 max-w-[240px] truncate"
                          >
                            <span className="truncate">{c.title || c.url}</span>
                            <ExternalLink className="w-3 h-3 shrink-0" />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
                </section>

                <hr className="border-white/[0.08]" />

                {/* 2. Packaging */}
                <section className="space-y-4">
                  <h3 className="font-display font-bold text-base text-white">
                    2. Упаковка канала
                  </h3>

                  <div className="space-y-2">
                    <div className="text-xs text-slate-400">
                      Выберите вариант названия и @ника (можно отредактировать ниже):
                    </div>
                    {scoutResult.nameOptions.map((opt, idx) => {
                      const active = selectedNameIdx === idx;
                      return (
                        <div
                          key={`${opt.handle}-${idx}`}
                          className={`p-3 rounded-2xl border flex items-center justify-between gap-2 transition-colors ${
                            active
                              ? 'bg-[var(--accent-soft)] border-[var(--accent)]'
                              : 'bg-[#0B0F19] border-white/[0.08]'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => handlePickOption(idx)}
                            className="flex-1 min-w-0 text-left cursor-pointer"
                          >
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-sm text-white truncate">
                                {opt.name}
                              </span>
                              {active && <Check className="w-4 h-4 text-[var(--accent)] shrink-0" />}
                            </div>
                            <div className="text-xs font-mono text-slate-300 mt-0.5">
                              {opt.handle}
                            </div>
                            {opt.angle && (
                              <div className="text-[11px] text-slate-400 mt-0.5 line-clamp-1">
                                {opt.angle}
                              </div>
                            )}
                          </button>
                          <CopyButton text={`${opt.name} ${opt.handle}`} label="Копир." />
                        </div>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="space-y-1.5 block">
                      <span className="text-xs font-medium text-slate-400">Итоговое название</span>
                      <input
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0B0F19] border border-white/[0.1] text-sm text-white focus:outline-none focus:border-[var(--accent)]"
                      />
                    </label>
                    <label className="space-y-1.5 block">
                      <span className="text-xs font-medium text-slate-400">Итоговый @ник</span>
                      <input
                        type="text"
                        value={handle}
                        onChange={(e) => setHandle(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0B0F19] border border-white/[0.1] text-sm font-mono text-white focus:outline-none focus:border-[var(--accent)]"
                      />
                    </label>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-slate-400">
                        Готовая шапка профиля (био)
                      </span>
                      <CopyButton text={bio} label="Скопировать био" />
                    </div>
                    <textarea
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                      rows={2}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B0F19] border border-white/[0.1] text-sm text-white focus:outline-none focus:border-[var(--accent)] resize-none"
                    />
                  </div>

                  <div className="space-y-3">
                    <div className="flex items-center gap-4">
                      <ChannelAvatar
                        channel={{ name, avatarEmoji, avatarImage, brandColor }}
                        size="lg"
                      />
                      <div className="space-y-1.5 flex-1">
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/*"
                          onChange={handlePhotoUpload}
                          className="hidden"
                        />
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="min-h-[44px] px-4 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.12] text-sm font-semibold text-white inline-flex items-center gap-2 cursor-pointer"
                          >
                            <Upload className="w-4 h-4" />
                            <span>Загрузить аватарку</span>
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
                        {uploadError && <p className="text-xs text-rose-400">{uploadError}</p>}
                      </div>
                    </div>
                    <div className="grid grid-cols-8 gap-1.5">
                      {EMOJI_PALETTE.slice(0, 16).map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => {
                            setAvatarEmoji(emoji);
                            setAvatarImage(undefined);
                          }}
                          className={`h-9 rounded-lg text-lg flex items-center justify-center cursor-pointer border ${
                            !avatarImage && avatarEmoji === emoji
                              ? 'bg-[var(--accent-soft)] border-[var(--accent)]'
                              : 'bg-[#0B0F19] border-white/[0.06]'
                          }`}
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  </div>
                </section>

                <hr className="border-white/[0.08]" />

                {/* 3. Auto settings */}
                <section className="space-y-4">
                  <h3 className="font-display font-bold text-base text-white">
                    3. Автонастройки конвейера
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <span className="text-xs font-medium text-slate-400 block">
                        Рекомендуемый хронометраж
                      </span>
                      <div className="grid grid-cols-2 gap-2">
                        {DURATION_OPTIONS.map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => setDuration(opt.value)}
                            className={`min-h-[44px] px-3 rounded-xl text-xs font-semibold border cursor-pointer ${
                              duration === opt.value
                                ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-white'
                                : 'bg-[#0B0F19] border-white/[0.08] text-slate-300'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <span className="text-xs font-medium text-slate-400 block">
                        Фирменный цвет обложек ({brandColor})
                      </span>
                      <div className="flex items-center gap-2 flex-wrap pt-1">
                        {BRAND_COLOR_SWATCHES.map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            onClick={() => setBrandColor(hex)}
                            className={`w-9 h-9 rounded-full cursor-pointer border-2 transition-transform ${
                              brandColor.toUpperCase() === hex
                                ? 'border-white scale-110'
                                : 'border-transparent'
                            }`}
                            style={{ backgroundColor: hex }}
                            aria-label={`Цвет ${hex}`}
                          />
                        ))}
                        <input
                          type="color"
                          value={brandColor}
                          onChange={(e) => setBrandColor(e.target.value.toUpperCase())}
                          className="w-9 h-9 rounded-full bg-transparent border border-white/20 cursor-pointer"
                          title="Свой цвет"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-slate-400">
                        Визуальный стиль промптов (Google Flow / Whisk)
                      </span>
                      <CopyButton text={visualStyle} label="Скопировать" />
                    </div>
                    <textarea
                      value={visualStyle}
                      onChange={(e) => setVisualStyle(e.target.value)}
                      rows={3}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B0F19] border border-white/[0.1] text-xs font-mono leading-relaxed text-slate-200 focus:outline-none focus:border-[var(--accent)] resize-none"
                    />
                  </div>
                </section>
              </>
            )
          )}
        </div>

        <div className="p-4 border-t border-white/[0.08] bg-[#111625] pb-safe shrink-0">
          {step === 'input' ? (
            <button
              type="button"
              onClick={handleRunScout}
              disabled={loading}
              className="w-full min-h-[50px] px-5 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] font-display font-bold text-sm sm:text-base flex items-center justify-center gap-2 hover:brightness-105 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-70"
            >
              {loading ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>{retryStatus || 'Разведка по выбранным сайтам…'}</span>
                </>
              ) : (
                <>
                  <Radar className="w-5 h-5" />
                  <span>Провести разведку и упаковать канал</span>
                </>
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSave}
              className="w-full min-h-[50px] px-5 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] font-display font-bold text-sm sm:text-base flex items-center justify-center gap-2 hover:brightness-105 active:scale-[0.98] transition-all cursor-pointer"
            >
              <Check className="w-5 h-5 stroke-[2.5]" />
              <span>Сохранить канал</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
