import { PRESET_SOURCES } from '../constants';
import { parseCustomDomains } from '../utils/storage';
import { X } from 'lucide-react';

interface SourceSelectorProps {
  sources: string[];
  onChange: (next: string[]) => void;
  customInput: string;
  onCustomInputChange: (val: string) => void;
  label?: string;
}

export function SourceSelector({
  sources,
  onChange,
  customInput,
  onCustomInputChange,
  label = 'Сайты-источники для разведки трендов',
}: SourceSelectorProps) {
  const togglePreset = (domain: string) => {
    if (sources.includes(domain)) {
      onChange(sources.filter((s) => s !== domain));
    } else {
      onChange([...sources, domain]);
    }
  };

  const addCustomFromInput = () => {
    const parsed = parseCustomDomains(customInput);
    if (parsed.length === 0) return;
    const merged = Array.from(new Set([...sources, ...parsed]));
    onChange(merged);
    onCustomInputChange('');
  };

  const presetDomains = new Set(PRESET_SOURCES.map((p) => p.domain));
  const customSelected = sources.filter((d) => !presetDomains.has(d));

  return (
    <div className="space-y-3">
      <div className="text-sm font-medium text-slate-200">{label}</div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        {PRESET_SOURCES.map((site) => {
          const active = sources.includes(site.domain);
          return (
            <button
              key={site.domain}
              type="button"
              onClick={() => togglePreset(site.domain)}
              className={`min-h-[44px] px-3 rounded-xl text-sm font-medium flex items-center justify-between gap-2 transition-all duration-150 cursor-pointer border active:scale-[0.98] ${
                active
                  ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-white'
                  : 'bg-[#0F1523] border-white/[0.08] text-slate-300 hover:border-white/20 hover:text-white'
              }`}
            >
              <span className="truncate">{site.label}</span>
              <span
                className={`text-[11px] font-mono font-semibold shrink-0 ${
                  active ? 'text-[var(--accent)]' : 'text-slate-500'
                }`}
              >
                {site.shortLabel}
              </span>
            </button>
          );
        })}
      </div>

      {customSelected.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {customSelected.map((domain) => (
            <button
              key={domain}
              type="button"
              onClick={() => onChange(sources.filter((s) => s !== domain))}
              className="min-h-[36px] pl-3 pr-2 rounded-lg bg-white/[0.07] hover:bg-white/[0.12] border border-white/[0.12] text-xs font-medium text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <span>{domain}</span>
              <X className="w-3.5 h-3.5 text-slate-400" />
            </button>
          ))}
        </div>
      )}

      <div className="space-y-1.5">
        <label className="block text-xs font-medium text-slate-400">
          Свои сайты / источники (через запятую)
        </label>
        <div className="flex gap-2">
          <input
            type="text"
            value={customInput}
            onChange={(e) => onCustomInputChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addCustomFromInput();
              }
            }}
            placeholder="pikabu.ru, vc.ru, quora.com"
            className="flex-1 min-w-0 min-h-[44px] px-3.5 rounded-xl bg-[#0B0F19] border border-white/[0.1] text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[var(--accent)]"
          />
          <button
            type="button"
            onClick={addCustomFromInput}
            disabled={!customInput.trim()}
            className="min-h-[44px] px-4 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-sm font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40"
          >
            Добавить
          </button>
        </div>
      </div>
    </div>
  );
}
