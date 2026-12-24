import { useState, useRef, useEffect } from 'react';
import { Check, Copy } from 'lucide-react';
import { copyToClipboard } from '../utils/storage';

interface CopyButtonProps {
  text: string;
  label?: string;
  variant?: 'accent' | 'surface' | 'ghost';
  fullWidth?: boolean;
  className?: string;
}

export function CopyButton({
  text,
  label = 'Скопировать',
  variant = 'surface',
  fullWidth = false,
  className = '',
}: CopyButtonProps) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const handleCopy = async () => {
    if (!text) return;
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopied(true);
      if (timerRef.current) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setCopied(false), 1800);
    }
  };

  const baseStyles =
    'inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl font-semibold text-sm whitespace-nowrap shrink-0 transition-all duration-150 active:scale-[0.97] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] disabled:opacity-40';

  const variantStyles = copied
    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
    : variant === 'accent'
      ? 'bg-[var(--accent)] text-[var(--accent-fg)] border border-transparent hover:brightness-105'
      : variant === 'ghost'
        ? 'bg-white/[0.06] text-slate-100 border border-white/[0.1] hover:bg-white/[0.11]'
        : 'bg-[#1D2538] text-white border border-white/[0.12] hover:bg-[#252F47] hover:border-[var(--accent-border)]';

  return (
    <button
      type="button"
      onClick={handleCopy}
      disabled={!text}
      className={`${baseStyles} ${variantStyles} ${fullWidth ? 'w-full' : ''} ${className}`}
      aria-label={copied ? 'Скопировано' : label}
    >
      {copied ? (
        <>
          <Check className="w-4 h-4 stroke-[2.5]" />
          <span>Скопировано!</span>
        </>
      ) : (
        <>
          <Copy className="w-4 h-4" />
          <span>{label}</span>
        </>
      )}
    </button>
  );
}
