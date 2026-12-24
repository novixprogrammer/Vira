import { useState } from 'react';
import {
  Check,
  ClipboardPaste,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  Rocket,
} from 'lucide-react';
import { AIConfig, AIProviderId } from '../types';
import { AI_PROVIDERS, getProviderMeta } from '../constants';
import { verifyAIKeyDirect } from '../services/ai';

interface AIProviderFormProps {
  initialConfig?: AIConfig;
  submitLabel?: string;
  submitVariant?: 'gradient' | 'accent';
  showSteps?: boolean;
  onSuccess: (config: AIConfig) => Promise<void> | void;
}

export function AIProviderForm({
  initialConfig,
  submitLabel = 'Проверить и сохранить',
  submitVariant = 'gradient',
  showSteps = true,
  onSuccess,
}: AIProviderFormProps) {
  const [provider, setProvider] = useState<AIProviderId>(initialConfig?.provider || 'gemini');
  const [model, setModel] = useState<string>(
    initialConfig?.model || getProviderMeta(initialConfig?.provider || 'gemini').defaultModel
  );
  const [apiKey, setApiKey] = useState<string>(initialConfig?.apiKey || '');
  const [showKey, setShowKey] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [status, setStatus] = useState<{ type: 'ok' | 'err' | 'hint'; text: string } | null>(null);

  const meta = getProviderMeta(provider);

  const handleSelectProvider = (nextId: AIProviderId) => {
    setProvider(nextId);
    const nextMeta = getProviderMeta(nextId);
    setModel(nextMeta.defaultModel);
    if (initialConfig?.provider === nextId) {
      setApiKey(initialConfig.apiKey);
    } else {
      setApiKey('');
    }
    setStatus(null);
  };

  const handlePaste = async () => {
    setStatus(null);
    try {
      const text = await navigator.clipboard.readText();
      if (text && text.trim()) {
        setApiKey(text.trim());
      } else {
        setStatus({ type: 'hint', text: 'Буфер обмена пуст. Сначала скопируйте API-ключ.' });
      }
    } catch {
      setStatus({
        type: 'hint',
        text: 'Браузер ограничил чтение буфера — вставьте ключ вручную (долгое нажатие → Вставить).',
      });
    }
  };

  const handleSubmit = async () => {
    const trimmed = apiKey.trim();
    if (!trimmed || trimmed.length < 8) {
      setStatus({ type: 'err', text: `Вставьте полный API-ключ для ${meta.name}.` });
      return;
    }

    setVerifying(true);
    setStatus(null);
    try {
      const nextConfig: AIConfig = {
        provider,
        apiKey: trimmed,
        model: model || meta.defaultModel,
      };
      await verifyAIKeyDirect(nextConfig);
      await onSuccess(nextConfig);
      setStatus({ type: 'ok', text: `Ключ ${meta.name} проверен и сохранён!` });
    } catch (err) {
      setStatus({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : 'Не удалось проверить ключ. Проверьте провайдера и интернет.',
      });
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Provider selector grid */}
      <div className="space-y-2">
        <span className="text-xs font-medium text-slate-400 block">
          Выберите нейросеть (провайдера)
        </span>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {AI_PROVIDERS.map((item) => {
            const active = item.id === provider;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectProvider(item.id)}
                className={`p-3 rounded-2xl border text-left transition-all cursor-pointer active:scale-[0.99] min-h-[68px] ${
                  active
                    ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-white'
                    : 'bg-[#0B0F19] border-white/[0.08] text-slate-300 hover:border-white/20'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display font-bold text-sm text-white truncate">
                    {item.name}
                  </span>
                  {active ? (
                    <Check className="w-4 h-4 text-[var(--accent)] shrink-0" />
                  ) : (
                    item.badge && (
                      <span className="text-[10px] font-medium text-slate-400 shrink-0">
                        {item.badge}
                      </span>
                    )
                  )}
                </div>
                <div className="text-[11px] text-slate-400 mt-1 leading-snug">
                  {item.subtitle}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Dynamic mini guide */}
      {showSteps && (
        <ol className="space-y-2.5 text-sm text-slate-200 pt-1">
          {meta.steps.map((step, i) => (
            <li key={i} className="flex items-start gap-2.5">
              <span className="w-5 h-5 rounded-full bg-white/[0.09] text-white font-mono text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                {i + 1}
              </span>
              <span className="leading-snug text-[13px]">{step}</span>
            </li>
          ))}
        </ol>
      )}

      {/* Link to get key */}
      <a
        href={meta.getKeyUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="w-full min-h-[46px] px-4 rounded-2xl bg-white/[0.07] hover:bg-white/[0.13] border border-white/[0.12] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
      >
        <span>{meta.getKeyLabel}</span>
        <ExternalLink className="w-4 h-4 shrink-0" />
      </a>

      {/* Model selector */}
      <label className="block space-y-1.5">
        <span className="text-xs font-medium text-slate-400">Модель</span>
        <select
          value={model}
          onChange={(e) => setModel(e.target.value)}
          className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0B0F19] border border-white/[0.1] text-xs font-mono text-white focus:outline-none focus:border-[var(--accent)]"
        >
          {meta.modelOptions.map((opt) => (
            <option key={opt.id} value={opt.id}>
              {opt.label}
            </option>
          ))}
        </select>
      </label>

      {/* API Key input */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="ai-key-input" className="text-xs font-medium text-slate-400">
            API-ключ ({meta.shortName})
          </label>
          <button
            type="button"
            onClick={handlePaste}
            className="min-h-[34px] px-3 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.1] text-xs font-semibold text-slate-100 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ClipboardPaste className="w-3.5 h-3.5" />
            <span>Вставить из буфера</span>
          </button>
        </div>

        <div className="relative">
          <input
            id="ai-key-input"
            type={showKey ? 'text' : 'password'}
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !verifying) {
                e.preventDefault();
                handleSubmit();
              }
            }}
            placeholder={meta.keyPlaceholder}
            autoComplete="off"
            spellCheck={false}
            className="w-full min-h-[50px] pl-4 pr-12 rounded-2xl bg-[#0B0F19] border border-white/[0.12] text-sm font-mono text-white placeholder:text-slate-600 focus:outline-none focus:border-[var(--accent)]"
          />
          <button
            type="button"
            onClick={() => setShowKey((v) => !v)}
            className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-lg hover:bg-white/[0.08] flex items-center justify-center text-slate-400 hover:text-white cursor-pointer"
            aria-label={showKey ? 'Скрыть ключ' : 'Показать ключ'}
          >
            {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>

        <p className="text-[11px] text-slate-500">{meta.keyHint}</p>
      </div>

      {status && (
        <div
          className={`p-3 rounded-xl text-xs leading-relaxed border ${
            status.type === 'ok'
              ? 'bg-emerald-500/12 border-emerald-500/30 text-emerald-200'
              : status.type === 'hint'
                ? 'bg-amber-500/12 border-amber-500/30 text-amber-200'
                : 'bg-rose-500/12 border-rose-500/30 text-rose-200'
          }`}
        >
          {status.text}
        </div>
      )}

      <button
        type="button"
        onClick={handleSubmit}
        disabled={verifying}
        className={`w-full min-h-[52px] px-5 rounded-2xl font-display font-bold text-[15px] flex items-center justify-center gap-2 hover:brightness-105 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-70 ${
          submitVariant === 'accent'
            ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
            : 'text-[#0B0F19]'
        }`}
        style={
          submitVariant === 'gradient'
            ? { background: 'linear-gradient(135deg, #FF4D7E 0%, #FF9436 55%, #FFD600 100%)' }
            : undefined
        }
      >
        {verifying ? (
          <>
            <Loader2 className="w-5 h-5 animate-spin" />
            <span>Проверяем {meta.shortName}…</span>
          </>
        ) : (
          <>
            <Rocket className="w-5 h-5" />
            <span>{submitLabel}</span>
          </>
        )}
      </button>
    </div>
  );
}
