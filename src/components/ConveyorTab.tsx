import { useState, useEffect } from 'react';
import {
  ArrowRight,
  Clapperboard,
  Film,
  Image as ImageIcon,
  Loader2,
  MessageSquare,
  X,
} from 'lucide-react';
import { Channel, DurationOption, SeriesResult } from '../types';
import { DURATION_OPTIONS } from '../constants';
import { generateSeriesDirect } from '../services/ai';
import { CopyButton } from './CopyButton';

interface ConveyorTabProps {
  channel: Channel;
  topic: string;
  onTopicChange: (value: string) => void;
  series: SeriesResult | null;
  onSeriesGenerated: (series: SeriesResult) => void;
  onSendTitleToCover: (index: number) => void;
}

export function ConveyorTab({
  channel,
  topic,
  onTopicChange,
  series,
  onSeriesGenerated,
  onSendTitleToCover,
}: ConveyorTabProps) {
  const [duration, setDuration] = useState<DurationOption>(channel.defaultDuration);
  const [loading, setLoading] = useState(false);
  const [retryStatus, setRetryStatus] = useState<string | null>(null);
  const [error, setError] = useState('');

  // Sync default duration when switching channels
  useEffect(() => {
    setDuration(channel.defaultDuration);
  }, [channel.id, channel.defaultDuration]);

  const handleGenerate = async () => {
    const trimmed = topic.trim();
    if (trimmed.length < 2) {
      setError('Введите тему или предмет серии (или возьмите идею из вкладки «Разведка»).');
      return;
    }
    setError('');
    setRetryStatus(null);
    setLoading(true);
    try {
      const result = await generateSeriesDirect({
        topic: trimmed,
        duration,
        niche: channel.niche,
        language: channel.language,
        visualStyle: channel.visualStyle,
        handle: channel.handle,
        onStatus: setRetryStatus,
      });
      onSeriesGenerated(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось сгенерировать серию.');
    } finally {
      setLoading(false);
      setRetryStatus(null);
    }
  };

  const fullScriptText = series
    ? [
        `Тема: ${series.topic} (${series.duration} сек)`,
        '',
        ...series.beats.map(
          (b) => `[${b.timecode}] (${b.role})\nОзвучка: ${b.voiceover}\nКадр: ${b.visualAction}`
        ),
        '',
        `Прогноз досмотров: ${series.retentionForecast}`,
      ].join('\n')
    : '';

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Control panel */}
      <section className="p-4 sm:p-5 rounded-3xl bg-[#151B2B] border border-white/[0.08] space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="font-display font-bold text-xl sm:text-2xl text-white tracking-tight">
              Конвейер серии
            </h1>
            <p className="text-sm text-slate-400 mt-0.5">
              Сценарий, промпты Google Flow / Whisk и заголовки для обложки
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <label className="block text-xs font-medium text-slate-400">
            Тема / предмет серии
          </label>
          <div className="relative">
            <input
              type="text"
              value={topic}
              onChange={(e) => onTopicChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !loading) {
                  e.preventDefault();
                  handleGenerate();
                }
              }}
              placeholder="Например: Чайник в 6 утра жалуется на хозяина"
              className="w-full min-h-[50px] pl-4 pr-11 rounded-2xl bg-[#0B0F19] border border-white/[0.1] text-base text-white placeholder:text-slate-500 focus:outline-none focus:border-[var(--accent)]"
            />
            {topic && (
              <button
                type="button"
                onClick={() => onTopicChange('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-lg hover:bg-white/[0.08] flex items-center justify-center text-slate-400 hover:text-white cursor-pointer"
                aria-label="Очистить тему"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Duration chips */}
        <div className="space-y-2">
          <span className="text-xs font-medium text-slate-400 block">
            Длительность видео
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {DURATION_OPTIONS.map((opt) => {
              const active = duration === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setDuration(opt.value)}
                  className={`min-h-[52px] px-3 py-2 rounded-2xl border text-left transition-all cursor-pointer active:scale-[0.98] ${
                    active
                      ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-white'
                      : 'bg-[#0B0F19] border-white/[0.08] text-slate-300 hover:border-white/20'
                  }`}
                >
                  <div className="font-display font-bold text-sm leading-tight tabular-nums">
                    {opt.label}
                  </div>
                  <div
                    className={`text-[11px] mt-0.5 leading-tight ${
                      active ? 'text-[var(--accent)]' : 'text-slate-500'
                    }`}
                  >
                    {opt.hint}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={handleGenerate}
          disabled={loading}
          className="w-full min-h-[52px] px-6 rounded-2xl bg-[var(--accent)] text-[var(--accent-fg)] font-display font-bold text-[15px] flex items-center justify-center gap-2.5 hover:brightness-105 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-70"
        >
          {loading ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>{retryStatus || 'Собираем сценарий и промпты…'}</span>
            </>
          ) : (
            <>
              <Clapperboard className="w-5 h-5 stroke-[2.2]" />
              <span>Сгенерировать серию</span>
            </>
          )}
        </button>

        {error && (
          <div className="p-3.5 rounded-xl bg-rose-500/12 border border-rose-500/30 text-sm text-rose-200">
            {error}
          </div>
        )}
      </section>

      {/* Output blocks */}
      {loading && !series ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="p-5 rounded-3xl bg-[#151B2B] border border-white/[0.06] space-y-3 animate-pulse"
            >
              <div className="h-6 w-1/2 rounded bg-white/[0.1]" />
              <div className="h-24 w-full rounded-xl bg-white/[0.06]" />
            </div>
          ))}
        </div>
      ) : series ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Block 1: Script */}
          <section className="p-5 rounded-3xl bg-[#151B2B] border border-white/[0.08] space-y-4 lg:col-span-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-mono text-[var(--accent)] tabular-nums">
                  Блок 1 · {series.duration} сек
                </div>
                <h2 className="font-display font-bold text-lg text-white leading-snug mt-0.5">
                  Сценарий: {series.topic}
                </h2>
              </div>
              <CopyButton text={fullScriptText} label="Скопировать сценарий" variant="accent" />
            </div>

            <div className="divide-y divide-white/[0.07]">
              {series.beats.map((beat, idx) => (
                <div key={idx} className="py-3.5 first:pt-1 last:pb-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono font-semibold text-[var(--accent)] tabular-nums">
                      {beat.timecode}
                    </span>
                    <span aria-hidden="true" className="text-slate-600">·</span>
                    <span className="font-semibold text-slate-200">{beat.role}</span>
                  </div>
                  <p className="text-[15px] text-white leading-relaxed">{beat.voiceover}</p>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Кадр: {beat.visualAction}
                  </p>
                </div>
              ))}
            </div>

            {series.retentionForecast && (
              <div className="pt-3 border-t border-white/[0.08] text-xs sm:text-sm text-slate-300 leading-relaxed">
                <span className="font-semibold text-[var(--accent)]">Прогноз досмотров: </span>
                {series.retentionForecast}
              </div>
            )}
          </section>

          {/* Block 2: Image Reference Prompt */}
          <section className="p-5 rounded-3xl bg-[#151B2B] border border-white/[0.08] flex flex-col gap-3.5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-mono text-[var(--accent)]">
                  Блок 2 · Google Flow / Whisk
                </div>
                <h2 className="font-display font-bold text-lg text-white flex items-center gap-2 mt-0.5">
                  <ImageIcon className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>Фото-референс 9:16 (EN)</span>
                </h2>
              </div>
              <CopyButton text={series.imagePromptEn} label="Скопировать" variant="accent" />
            </div>

            <div className="flex-1 p-3.5 rounded-2xl bg-[#0B0F19] border border-white/[0.06] text-xs sm:text-[13px] font-mono leading-relaxed text-slate-200 whitespace-pre-wrap break-words select-all">
              {series.imagePromptEn}
            </div>
          </section>

          {/* Block 3: Video Animation Prompt */}
          <section className="p-5 rounded-3xl bg-[#151B2B] border border-white/[0.08] flex flex-col gap-3.5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-mono text-[var(--accent)] tabular-nums">
                  Блок 3 · Google Flow / Veo 3 / Runway · {series.duration} сек
                </div>
                <h2 className="font-display font-bold text-lg text-white flex items-center gap-2 mt-0.5">
                  <Film className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>Видео-промпт 9:16 (RU-озвучка и SFX)</span>
                </h2>
              </div>
              <CopyButton text={series.videoPromptEn} label="Скопировать" variant="accent" />
            </div>

            <p className="text-xs text-slate-400 leading-relaxed -mt-1">
              Со встроенным липсинком, точной русской репликой из сценария и звуковыми эффектами
              без фоновой музыки.
            </p>

            <div className="flex-1 p-3.5 rounded-2xl bg-[#0B0F19] border border-white/[0.06] text-xs sm:text-[13px] font-mono leading-relaxed text-slate-200 whitespace-pre-wrap break-words select-all">
              {series.videoPromptEn}
            </div>
          </section>

          {/* Block 4: Captions, Comment Trigger & 3 Cover Titles */}
          <section className="p-5 rounded-3xl bg-[#151B2B] border border-white/[0.08] space-y-5 lg:col-span-2">
            <div>
              <div className="text-xs font-mono text-[var(--accent)]">
                Блок 4 · Публикация и обложка
              </div>
              <h2 className="font-display font-bold text-lg text-white flex items-center gap-2 mt-0.5">
                <MessageSquare className="w-4 h-4 text-slate-400 shrink-0" />
                <span>Субтитры, вопрос в комментарии и заголовки</span>
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-400">
                    Текст для субтитров и описания
                  </span>
                  <CopyButton text={series.caption} label="Скопировать" />
                </div>
                <div className="p-3.5 rounded-2xl bg-[#0B0F19] border border-white/[0.06] text-sm text-slate-100 leading-relaxed whitespace-pre-wrap">
                  {series.caption}
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-400">
                    Триггерный вопрос в комментарии
                  </span>
                  <CopyButton text={series.commentQuestion} label="Скопировать" />
                </div>
                <div className="p-3.5 rounded-2xl bg-[#0B0F19] border border-white/[0.06] text-sm text-slate-100 leading-relaxed">
                  {series.commentQuestion}
                </div>
              </div>
            </div>

            <div className="space-y-2.5 pt-2 border-t border-white/[0.08]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-400">
                  3 варианта заголовка для обложки (уже переданы во вкладку «Обложка»)
                </span>
              </div>
              <div className="space-y-2.5">
                {series.coverTitles.map((title, idx) => (
                  <div
                    key={`${title}-${idx}`}
                    className="p-3 rounded-2xl bg-[#0B0F19] border border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  >
                    <div className="flex items-center gap-3 min-w-0 px-1">
                      <span className="font-mono text-xs text-slate-500 tabular-nums shrink-0">
                        0{idx + 1}
                      </span>
                      <span className="font-display font-bold text-base text-white break-words">
                        {title}
                      </span>
                    </div>
                    <div className="flex gap-2 shrink-0">
                      <CopyButton text={title} label="Скопировать" />
                      <button
                        type="button"
                        onClick={() => onSendTitleToCover(idx)}
                        className="min-h-[44px] px-3.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.13] text-xs font-semibold text-white inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        <span>Обложка</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>
      ) : (
        <div className="p-8 sm:p-10 rounded-3xl bg-[#151B2B]/60 border border-white/[0.06] text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-[var(--accent-soft)] mx-auto flex items-center justify-center text-[var(--accent)]">
            <Clapperboard className="w-6 h-6" />
          </div>
          <h2 className="font-display font-bold text-base text-white">
            Серия ещё не сгенерирована
          </h2>
          <p className="text-sm text-slate-400 max-w-md mx-auto leading-relaxed">
            Введите тему выше, выберите длительность и нажмите «Сгенерировать серию». При создании
            новой серии старое фото во вкладке «Обложка» автоматически сбросится.
          </p>
        </div>
      )}
    </div>
  );
}
