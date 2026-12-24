import {
  Compass,
  Image as ImageIcon,
  MessageSquareText,
  Plus,
  UserCircle2,
} from 'lucide-react';
import { ActiveTab } from '../types';

interface BottomNavProps {
  activeTab: ActiveTab;
  onChange: (tab: ActiveTab) => void;
}

export function BottomNav({ activeTab, onChange }: BottomNavProps) {
  const renderTab = (id: ActiveTab, label: string, Icon: typeof Compass) => {
    const active = activeTab === id;
    return (
      <button
        key={id}
        type="button"
        onClick={() => onChange(id)}
        className={`relative flex flex-col items-center justify-center gap-1 min-h-[44px] transition-colors cursor-pointer ${
          active ? 'text-[var(--accent)]' : 'text-slate-400 hover:text-slate-200'
        }`}
        aria-current={active ? 'page' : undefined}
      >
        {active && (
          <span
            aria-hidden="true"
            className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-[3px] rounded-b-full bg-[var(--accent)]"
          />
        )}
        <Icon className={`w-[21px] h-[21px] ${active ? 'stroke-[2.3]' : 'stroke-[1.9]'}`} />
        <span className="text-[10px] font-semibold tracking-tight leading-none whitespace-nowrap">
          {label}
        </span>
      </button>
    );
  };

  const conveyorActive = activeTab === 'conveyor';

  return (
    <nav
      className="fixed bottom-0 left-0 right-0 z-40 bg-[#0B0F19]/94 backdrop-blur-md border-t border-white/[0.08] pb-safe"
      aria-label="Основная навигация"
    >
      <div className="max-w-xl mx-auto grid grid-cols-5 items-center h-16 px-1">
        {renderTab('scout', 'Разведка', Compass)}
        {renderTab('chat', 'ИИ-Чат', MessageSquareText)}

        {/* Raised center gradient + button */}
        <div className="flex items-center justify-center h-full relative">
          <button
            type="button"
            onClick={() => onChange('conveyor')}
            aria-label="Создать новую серию"
            aria-current={conveyorActive ? 'page' : undefined}
            className={`-mt-6 w-14 h-14 rounded-full flex items-center justify-center text-[#0B0F19] border-4 border-[#0B0F19] shadow-xl active:scale-95 transition-transform cursor-pointer ${
              conveyorActive ? 'ring-2 ring-white/80' : ''
            }`}
            style={{
              background: 'linear-gradient(135deg, #FF2E7E 0%, #FF7A2F 55%, #FFD600 100%)',
              boxShadow: '0 8px 24px rgba(255, 77, 126, 0.35)',
            }}
          >
            <Plus className="w-7 h-7 stroke-[2.8]" />
          </button>
        </div>

        {renderTab('cover', 'Обложка', ImageIcon)}
        {renderTab('profile', 'Профиль', UserCircle2)}
      </div>
    </nav>
  );
}
