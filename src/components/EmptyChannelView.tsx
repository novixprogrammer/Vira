import { Plus } from 'lucide-react';
import { ViraLogo } from './ViraLogo';

interface EmptyChannelViewProps {
  onCreateFirstChannel: () => void;
  title?: string;
  description?: string;
}

export function EmptyChannelView({
  onCreateFirstChannel,
  title = 'Создайте свой первый канал',
  description = 'Vira проведёт разведку трендов на выбранных сайтах, придумает упаковку и настроит конвейер сценариев, промптов и обложек.',
}: EmptyChannelViewProps) {
  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center text-center px-4 py-10 space-y-5 animate-fade-in">
      <ViraLogo size="lg" showWordmark={false} showSubtitle={false} />
      <div className="space-y-2 max-w-md">
        <h1 className="font-display font-bold text-2xl text-white tracking-tight">{title}</h1>
        <p className="text-sm sm:text-[15px] text-slate-400 leading-relaxed">{description}</p>
      </div>
      <button
        type="button"
        onClick={onCreateFirstChannel}
        className="min-h-[54px] px-7 rounded-2xl text-[#0B0F19] font-display font-bold text-[15px] inline-flex items-center justify-center gap-2 hover:brightness-105 active:scale-[0.98] transition-all cursor-pointer shadow-xl"
        style={{
          background: 'linear-gradient(135deg, #FF2E7E 0%, #FF7A2F 55%, #FFD600 100%)',
        }}
      >
        <Plus className="w-5 h-5 stroke-[2.8]" />
        <span>Создать первый канал</span>
      </button>
    </div>
  );
}
