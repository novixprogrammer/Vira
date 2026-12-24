import { useState } from 'react';
import {
  ArrowRight,
  ExternalLink,
  Globe,
  Loader2,
  Plus,
  Radar,
  RefreshCw,
  X,
} from 'lucide-react';
import { Channel, CitationSource, TrendIdea } from '../types';
import { PRESET_SOURCES } from '../constants';
import { getSourceMeta, parseCustomDomains } from '../utils/storage';
import { findIdeasDirect } from '../services/ai';
import { CopyButton } from './CopyButton';

interface ScoutTabProps {
  channel: Channel;
  ideas: TrendIdea[];
  citations: CitationSource[];
  onUpdateSources: (sources: string[]) => void;
  onIdeasLoaded: (ideas: TrendIdea[], citations: CitationSource[]) => void;
  onTakeIdea: (topic: string) => void;
}

export function ScoutTab({
  channel,
  ideas,
  citations,
  onUpdateSources,
  onIdeasLoaded,
  onTakeIdea,
}: ScoutTabProps) {
  const [loading, setLoading] = useState(false);
  const [retryStatus, setRetryStatus] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [showAddSite, setShowAddSite] = useState(false);
  const [newSiteInput, setNewSiteInput] = useState('');

  const handleFindIdeas = async () => {
    setError('');
    setRetryStatus(null);
    if (channel.sources.length === 0) {
      setError('Добавьте хотя бы один сайт-источник выше.');
      return;
    }
    setLoading(true);
    try {
      const result = await findIdeasDirect({
        niche: channel.niche,
        language: channel.language,
        sources: channel.sources,
        channelName: channel.name,
        onStatus: setRetryStatus,
      });
      onIdeasLoaded(result.ideas, result.citations);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось найти идеи.');
    } finally {
      setLoading(false);
      setRetryStatus(null);
    }
  };

  const toggleSource = (domain: string) => {
    if (channel.sources.includes(domain)) {
      if (channel.sources.length === 1) return; // keep at least one
      onUpdateSources(channel.sources.filter((s) => s !== domain));
    } else {
      onUpdateSources([...channel.sources, domain]);
    }
  };

  const handleAddCustomSite = () => {
    const parsed = parseCustomDomains(newSiteInput);
    if (parsed.length === 0) return;
    onUpdateSources(Array.from(new Set([...channel.sources, ...parsed])));
    setNewSiteInput('');
    setShowAddSite(false);
  };

  const availablePresets = PRESET_SOURCES.filter((p) => !channel.sources.includes(p.domain));

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Pinned sources panel */}
      <section className="p-4 sm:p-5 rounded-3xl bg-[#151B2B] border border-white/[0.08] space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-display font-bold text-xl sm:text-2xl text-white tracking-tight">
              Разведка трендов
            </h1>
            <p className="text-sm text-slate-400 mt-0.5 leading-snug">
              Ниша: <span className="text-slate-200">{channel.niche}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddSite((v) => !v)}
            className="min-h-[40px] px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.1] text-xs font-semibold text-white inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Сайты</span>
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {channel.sources.map((domain) => {
            const meta = getSourceMeta(domain);
            return (
              <button
                key={domain}
                type="button"
                onClick={() => toggleSource(domain)}
                title={channel.sources.length > 1 ? 'Убрать источник' : 'Должен остаться минимум 1 источник'}
                className="min-h-[38px] pl-3 pr-2.5 rounded-xl bg-[#0B0F19] border border-white/[0.1] hover:border-white/25 text-xs font-medium text-slate-200 inline-flex items-center gap-2 cursor-pointer transition-colors"
              >
                <span className="font-mono font-semibold text-[var(--accent)]">
                  {meta.shortLabel}
                </span>
                <span>{domain}</span>
                {channel.sources.length > 1 && (
                  <X className="w-3.5 h-3.5 text-slate-500 hover:text-white" />
                )}
              </button>
            );
          })}
        </div>

        {showAddSite && (
          <div className="pt-3 border-t border-white/[0.08] space-y-3">
            {availablePresets.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {availablePresets.map((preset) => (
                  <button
                    key={preset.domain}
                    type="button"
                    onClick={() => toggleSource(preset.domain)}
                    className="min-h-[38px] px-3 rounded-xl bg-white/[0.05] hover:bg-[var(--accent-soft)] border border-white/[0.08] hover:border-[var(--accent)] text-xs font-medium text-slate-200 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5 text-[var(--accent)]" />
                    <span>{preset.label}</span>
                  </button>
                ))}
              </div>
            )}
            <div className="flex gap-2">
              <input
                type="text"
                value={newSiteInput}
                onChange={(e) => setNewSiteInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddCustomSite();
                  }
                }}
                placeholder="Свой домен (например: pikabu.ru)"
                className="flex-1 min-w-0 min-h-[44px] px-3.5 rounded-xl bg-[#0B0F19] border border-white/[0.1] text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[var(--accent)]"
              />
              <button
                type="button"
                onClick={handleAddCustomSite}
                disabled={!newSiteInput.trim()}
                className="min-h-[44px] px-4 rounded-xl bg-white/[0.1] hover:bg-white/[0.16] text-sm font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40"
              >
                Добавить
              </button>
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={handleFindIdeas}
          disabled={loading}
          className="w-full sm:w-auto sm:min-w-[260px] min-h-[50px] px-6 rounded-2xl bg-[var(--accent)] text-[var(--accent-fg)] font-display font-bold text-[15px] inline-flex items-center justify-center gap-2.5 hover:brightness-105 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-70"
        >
          {loading ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>{retryStatus || 'Ищем свежие тренды…'}</span>
            </>
          ) : ideas.length > 0 ? (
            <>
              <RefreshCw className="w-4 h-4 stroke-[2.5]" />
              <span>Обновить: найти 5 горячих идей</span>
            </>
          ) : (
            <>
              <Radar className="w-5 h-5 stroke-[2.5]" />
              <span>Найти 5 горячих идей</span>
            </>
          )}
        </button>

        {error && (
          <div className="p-3.5 rounded-xl bg-rose-500/12 border border-rose-500/30 text-sm text-rose-200">
            {error}
          </div>
        )}
      </section>

      {/* Ideas list */}
      {loading && ideas.length === 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="p-5 rounded-3xl bg-[#151B2B] border border-white/[0.06] space-y-3 animate-pulse"
            >
              <div className="h-4 w-24 rounded bg-white/[0.08]" />
              <div className="h-5 w-4/5 rounded bg-white/[0.1]" />
              <div className="h-12 w-full rounded bg-white/[0.06]" />
              <div className="h-11 w-full rounded-xl bg-white/[0.06]" />
            </div>
          ))}
        </div>
      ) : ideas.length > 0 ? (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-2 px-1">
            <h2 className="font-display font-bold text-base text-white">
              Горячие темы ({ideas.length})
            </h2>
            <span className="text-xs text-slate-400">
              Передайте тему в «Конвейер» в 1 нажатие
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {ideas.map((idea, index) => {
              const meta = getSourceMeta(idea.sourceDomain);
              const copyText = `${idea.topic}\nХук: ${idea.hook}\nПочему залетает: ${idea.whyViral}`;
              return (
                <article
                  key={idea.id}
                  className="p-5 rounded-3xl bg-[#151B2B] border border-white/[0.08] flex flex-col gap-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0 text-xs">
                      <span className="font-mono font-semibold text-slate-500 tabular-nums">
                        0{index + 1}
                      </span>
                      <span aria-hidden="true" className="text-slate-600">·</span>
                      <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-[var(--accent)] truncate">
                        <Globe className="w-3.5 h-3.5 shrink-0" />
                        <span>{meta.shortLabel}</span>
                        <span className="font-sans font-normal text-slate-400 truncate">
                          {idea.sourceDomain}
                        </span>
                      </span>
                    </div>
                    {idea.sourceUrl && (
                      <a
                        href={idea.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="w-9 h-9 rounded-lg hover:bg-white/[0.08] flex items-center justify-center text-slate-400 hover:text-white shrink-0"
                        title="Открыть источник"
                        aria-label="Открыть источник"
                      >
                        <ExternalLink className="w-4 h-4" />
                      </a>
                    )}
                  </div>

                  <div className="space-y-2 flex-1">
                    <h3 className="font-display font-bold text-lg text-white leading-snug">
                      {idea.topic}
                    </h3>
                    <p className="text-sm text-slate-200 leading-relaxed">
                      <span className="text-slate-400">Хук: </span>
                      {idea.hook}
                    </p>
                    <p className="text-xs text-slate-400 leading-relaxed">{idea.whyViral}</p>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2 pt-1">
                    <CopyButton text={copyText} label="Скопировать" />
                    <button
                      type="button"
                      onClick={() => onTakeIdea(idea.topic)}
                      className="flex-1 min-h-[44px] px-4 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] font-display font-bold text-sm inline-flex items-center justify-center gap-2 hover:brightness-105 active:scale-[0.98] transition-all cursor-pointer"
                    >
                      <span>Взять в работу</span>
                      <ArrowRight className="w-4 h-4 stroke-[2.5]" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          {citations.length > 0 && (
            <div className="p-4 rounded-2xl bg-[#151B2B]/70 border border-white/[0.06] space-y-2">
              <div className="text-xs font-medium text-slate-400">
                Проверенные источники из Google Search:
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                {citations.slice(0, 6).map((c) => (
                  <a
                    key={c.url}
                    href={c.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs text-slate-300 hover:text-[var(--accent)] underline decoration-white/20 underline-offset-2 max-w-[260px] truncate"
                  >
                    <span className="truncate">{c.title || c.url}</span>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>
                ))}
              </div>
            </div>
          )}
        </section>
      ) : (
        <div className="p-8 sm:p-10 rounded-3xl bg-[#151B2B]/60 border border-white/[0.06] text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-[var(--accent-soft)] mx-auto flex items-center justify-center text-[var(--accent)]">
            <Radar className="w-6 h-6" />
          </div>
          <h2 className="font-display font-bold text-base text-white">
            Разведка готова к запуску
          </h2>
          <p className="text-sm text-slate-400 max-w-md mx-auto leading-relaxed">
            Нажмите «Найти 5 горячих идей» — система проверит актуальные форматы строго на
            выбранных сайтах ({channel.sources.join(', ')}) и вернёт готовые темы для конвейера.
          </p>
        </div>
      )}
    </div>
  );
}
