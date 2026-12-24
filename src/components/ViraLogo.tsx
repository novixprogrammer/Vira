interface ViraLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  showSubtitle?: boolean;
  className?: string;
}

export function ViraLogo({
  size = 'md',
  showWordmark = true,
  showSubtitle = false,
  className = '',
}: ViraLogoProps) {
  const iconSizes = {
    sm: 'w-8 h-8 rounded-[10px]',
    md: 'w-11 h-11 rounded-[13px]',
    lg: 'w-16 h-16 rounded-[20px]',
  };

  const titleSizes = {
    sm: 'text-[17px]',
    md: 'text-2xl',
    lg: 'text-4xl',
  };

  return (
    <div className={`inline-flex items-center gap-3 ${className}`}>
      <div
        className={`${iconSizes[size]} shrink-0 shadow-lg flex items-center justify-center relative overflow-hidden`}
        style={{
          background: 'linear-gradient(135deg, #FF2E7E 0%, #FF7A2F 55%, #FFD600 100%)',
        }}
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 36 36"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="w-[68%] h-[68%]"
        >
          {/* Minimalist geometric V + play motion mark */}
          <path
            d="M8.5 9.5L17.2 26.8C17.55 27.5 18.55 27.5 18.9 26.8L27.5 9.5"
            stroke="#0B0F19"
            strokeWidth="4.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="18" cy="12" r="2.6" fill="#FFFFFF" />
        </svg>
      </div>

      {(showWordmark || showSubtitle) && (
        <div className="min-w-0 text-left">
          {showWordmark && (
            <div
              className={`font-display font-extrabold tracking-tight text-white leading-none ${titleSizes[size]}`}
            >
              Vira
            </div>
          )}
          {showSubtitle && (
            <div className="text-[11px] sm:text-xs font-medium text-slate-400 tracking-wide mt-1 leading-none">
              AI Short Video &amp; Reels Studio
            </div>
          )}
        </div>
      )}
    </div>
  );
}
