import { AIProviderId, CoverState, DurationOption } from './types';

export const APP_VERSION = '1.0.2';

export interface PresetSource {
  domain: string;
  label: string;
  shortLabel: string;
}

export interface AIProviderMeta {
  id: AIProviderId;
  name: string;
  shortName: string;
  badge?: string;
  subtitle: string;
  keyHint: string;
  keyPlaceholder: string;
  getKeyUrl: string;
  getKeyLabel: string;
  defaultModel: string;
  modelOptions: Array<{ id: string; label: string }>;
  supportsSearch: boolean;
  steps: string[];
}

export const AI_PROVIDERS: AIProviderMeta[] = [
  {
    id: 'gemini',
    name: 'Google Gemini',
    shortName: 'Google AI',
    badge: 'Рекомендуется',
    subtitle: 'Есть бесплатный поиск трендов',
    keyHint: 'Подходят любые ключи (AIza…, AQ.… и др.)',
    keyPlaceholder: 'AIzaSy… или AQ.…',
    getKeyUrl: 'https://aistudio.google.com/apikey',
    getKeyLabel: 'Получить бесплатный ключ в Google AI Studio',
    defaultModel: 'gemini-2.5-flash',
    modelOptions: [
      { id: 'gemini-2.5-flash', label: 'Быстрая (авто-резерв при лимите)' },
      { id: 'gemini-3.5-flash-lite', label: 'Облегчённая (высокий лимит)' },
    ],
    supportsSearch: true,
    steps: [
      'Откройте Google AI Studio по кнопке ниже.',
      'Нажмите «Create API key» и скопируйте ключ.',
      'Вставьте ключ в поле ниже и запустите Vira.',
    ],
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    shortName: 'OpenRouter',
    badge: 'Free модели',
    subtitle: 'Llama, DeepSeek, Qwen и др.',
    keyHint: 'Ключ начинается с sk-or-…',
    keyPlaceholder: 'sk-or-v1-…',
    getKeyUrl: 'https://openrouter.ai/keys',
    getKeyLabel: 'Получить ключ на OpenRouter',
    defaultModel: 'google/gemini-2.5-flash',
    modelOptions: [
      { id: 'google/gemini-2.5-flash', label: 'Универсальная быстрая' },
      { id: 'deepseek/deepseek-chat:free', label: 'DeepSeek Chat (Free)' },
      { id: 'meta-llama/llama-3.3-70b-instruct:free', label: 'Llama 3.3 70B (Free)' },
      { id: 'qwen/qwen-2.5-72b-instruct:free', label: 'Qwen 2.5 72B (Free)' },
    ],
    supportsSearch: false,
    steps: [
      'Откройте раздел Keys на сайте OpenRouter.',
      'Создайте бесплатный ключ (начинается с sk-or-…).',
      'Вставьте ключ и выберите нужную модель.',
    ],
  },
  {
    id: 'groq',
    name: 'Groq',
    shortName: 'Groq',
    badge: 'Сверхбыстрый',
    subtitle: 'Бесплатный Llama 3.3 70B',
    keyHint: 'Ключ начинается с gsk_…',
    keyPlaceholder: 'gsk_…',
    getKeyUrl: 'https://console.groq.com/keys',
    getKeyLabel: 'Получить ключ в Groq Console',
    defaultModel: 'llama-3.3-70b-versatile',
    modelOptions: [
      { id: 'llama-3.3-70b-versatile', label: 'Llama 3.3 70B Versatile' },
      { id: 'llama-3.1-8b-instant', label: 'Llama 3.1 8B Instant' },
    ],
    supportsSearch: false,
    steps: [
      'Откройте Groq Console → API Keys.',
      'Нажмите «Create API Key» (начинается с gsk_…).',
      'Вставьте ключ ниже и нажмите проверку.',
    ],
  },
  {
    id: 'openai',
    name: 'OpenAI',
    shortName: 'OpenAI',
    subtitle: 'GPT-4o mini напрямую',
    keyHint: 'Ключ начинается с sk-…',
    keyPlaceholder: 'sk-…',
    getKeyUrl: 'https://platform.openai.com/api-keys',
    getKeyLabel: 'Получить ключ в OpenAI Platform',
    defaultModel: 'gpt-4o-mini',
    modelOptions: [
      { id: 'gpt-4o-mini', label: 'GPT-4o mini (быстрый)' },
      { id: 'gpt-4o', label: 'GPT-4o' },
    ],
    supportsSearch: false,
    steps: [
      'Откройте OpenAI Platform → API keys.',
      'Создайте новый секретный ключ (начинается с sk-…).',
      'Вставьте ключ ниже и нажмите проверку.',
    ],
  },
];

export function getProviderMeta(id: AIProviderId): AIProviderMeta {
  return AI_PROVIDERS.find((p) => p.id === id) || AI_PROVIDERS[0];
}

export const CHAT_QUICK_PROMPTS: string[] = [
  'Придумай 5 вирусных ниш без лица',
  'Усиль мой хук для первых 2 секунд',
  'Разбери идею канала',
];

export const PRESET_SOURCES: PresetSource[] = [
  { domain: 'youtube.com', label: 'YouTube (Shorts)', shortLabel: 'YT' },
  { domain: 'instagram.com', label: 'Instagram (Reels)', shortLabel: 'IG' },
  { domain: 'tiktok.com', label: 'TikTok', shortLabel: 'TT' },
  { domain: 'reddit.com', label: 'Reddit', shortLabel: 'RD' },
  { domain: 'pinterest.com', label: 'Pinterest', shortLabel: 'PI' },
  { domain: 'x.com', label: 'X (Twitter)', shortLabel: 'X' },
];

export const DURATION_OPTIONS: Array<{ value: DurationOption; label: string; hint: string }> = [
  { value: '6-8', label: '6–8 сек', hint: 'Ультра-короткий' },
  { value: '10-15', label: '10–15 сек', hint: 'Быстрый' },
  { value: '15-30', label: '15–30 сек', hint: 'Сторителлинг' },
  { value: '30-60', label: '30–60 сек', hint: 'Глубокий' },
];

export const BRAND_COLOR_SWATCHES: string[] = [
  '#FFD600',
  '#FE2C55',
  '#25F4EE',
  '#22C55E',
  '#A855F7',
  '#F97316',
  '#38BDF8',
  '#F43F5E',
];

export const EMOJI_PALETTE: string[] = [
  '🚀', '🎬', '🔥', '🧠', '⚡', '👽', '🚗', '💸',
  '🎮', '🎧', '💀', '🦉', '🤖', '🏆', '☕', '🍳',
  '🧩', '🪞', '🧊', '🌶️', '📺', '🐱', '🦊', '🐯',
];

// Stylish 3D-style avatar presets for Vira user profiles
export const USER_AVATAR_PRESETS: Array<{ id: string; emoji: string; gradient: string; label: string }> = [
  { id: 'astro', emoji: '🧑‍🚀', gradient: 'linear-gradient(135deg, #6366F1 0%, #25F4EE 100%)', label: 'Космонавт' },
  { id: 'director', emoji: '🎬', gradient: 'linear-gradient(135deg, #FF2E7E 0%, #FFD600 100%)', label: 'Режиссёр' },
  { id: 'cyber', emoji: '🤖', gradient: 'linear-gradient(135deg, #0EA5E9 0%, #A855F7 100%)', label: 'Киборг' },
  { id: 'fire', emoji: '🦊', gradient: 'linear-gradient(135deg, #F97316 0%, #F43F5E 100%)', label: 'Лис' },
  { id: 'wizard', emoji: '🧙', gradient: 'linear-gradient(135deg, #7C3AED 0%, #EC4899 100%)', label: 'Стратег' },
  { id: 'ninja', emoji: '🥷', gradient: 'linear-gradient(135deg, #334155 0%, #0EA5E9 100%)', label: 'Ниндзя' },
  { id: 'alien', emoji: '👽', gradient: 'linear-gradient(135deg, #10B981 0%, #25F4EE 100%)', label: 'Пришелец' },
  { id: 'star', emoji: '🦁', gradient: 'linear-gradient(135deg, #F59E0B 0%, #EF4444 100%)', label: 'Лев' },
];

export const LANGUAGE_OPTIONS: string[] = [
  'Русский',
  'Английский',
  'Испанский',
  'Украинский',
  'Казахский',
  'Немецкий',
];

export const NICHE_EXAMPLES: string[] = [
  'страшные факты о космосе',
  'лайфхаки для авто',
  'психология отношений',
  'невероятные гаджеты и находки',
];

export const DEFAULT_COVER_STATE: CoverState = {
  selectedTitleIndex: 0,
  customTitle: '',
  positionY: 72,
  fontSize: 82,
  showFrame: true,
  showPlaque: true,
  showHandle: true,
  showSafeZone: false,
};

export const STORAGE_KEYS = {
  userProfile: 'vira_user_profile_v2',
  channels: 'vira_channels_v2',
  activeChannelId: 'vira_active_channel_v2',
  ideasByChannel: 'vira_ideas_v2',
  seriesByChannel: 'vira_series_v2',
  coversByChannel: 'vira_covers_v2',
  chatByChannel: 'vira_chat_v2',
  chatThreads: 'vira_chat_threads_v2',
  activeChatId: 'vira_active_chat_v2',
  aiConfig: 'vira_ai_config_v2',
  geminiApiKeyLegacy: 'vira_gemini_api_key_v1',
  syncQueue: 'vira_sync_queue_v2',
} as const;
