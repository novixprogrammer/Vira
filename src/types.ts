export type DurationOption = '6-8' | '10-15' | '15-30' | '30-60';

export type ActiveTab = 'scout' | 'chat' | 'conveyor' | 'cover' | 'profile';

export type AIProviderId = 'gemini' | 'openrouter' | 'groq' | 'openai';

export interface AIConfig {
  provider: AIProviderId;
  apiKey: string;
  model: string;
}

export interface UserProfile {
  uid: string;
  nickname: string; // Display handle e.g. "@creator"
  nicknameLower: string; // Lowercase unique key e.g. "creator"
  avatarEmoji: string;
  avatarImage?: string; // Compressed 250x250 JPEG base64 (< 30 KB)
  authMethod: 'password' | 'google';
  email?: string;
  passwordHash?: string; // PBKDF2-SHA256 "saltHex:hashHex"
  profileComplete: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
}

export interface ChatThread {
  id: string;
  title: string;
  channelId: string | null;
  messages: ChatMessage[];
  createdAt: number;
  updatedAt: number;
}

export interface Channel {
  id: string;
  name: string;
  handle: string;
  avatarEmoji: string;
  avatarImage?: string; // Compressed 250x250 JPEG base64 (< 30 KB)
  niche: string;
  bio: string;
  language: string;
  sources: string[];
  brandColor: string;
  defaultDuration: DurationOption;
  visualStyle: string;
  createdAt: number;
}

export interface CitationSource {
  url: string;
  title?: string;
}

export interface ViralFormat {
  title: string;
  platform: string;
  retentionTrigger: string;
  hookExample: string;
}

export interface NameOption {
  name: string;
  handle: string;
  angle: string;
}

export interface ScoutChannelResult {
  viralFormats: ViralFormat[];
  nameOptions: NameOption[];
  bio: string;
  recommended: {
    duration: DurationOption;
    visualStyle: string;
    brandColor: string;
    avatarEmoji: string;
  };
  citations: CitationSource[];
}

export interface TrendIdea {
  id: string;
  topic: string;
  hook: string;
  whyViral: string;
  sourceDomain: string;
  sourceTitle: string;
  sourceUrl?: string;
}

export interface ScriptBeat {
  timecode: string;
  role: string;
  voiceover: string;
  visualAction: string;
}

export interface SeriesResult {
  id: string;
  topic: string;
  duration: DurationOption;
  createdAt: number;
  beats: ScriptBeat[];
  retentionForecast: string;
  imagePromptEn: string;
  videoPromptEn: string;
  caption: string;
  commentQuestion: string;
  coverTitles: string[];
}

export interface CoverState {
  imageDataUrl?: string;
  selectedTitleIndex: number;
  customTitle: string;
  positionY: number; // 15..85 percent from top
  fontSize: number; // 48..128 px on 1080x1920 canvas
  showFrame: boolean;
  showPlaque: boolean;
  showHandle: boolean;
  showSafeZone: boolean;
}

export type SyncOperation =
  | { kind: 'profile'; uid: string; data: UserProfile; ts: number }
  | { kind: 'aiConfig'; uid: string; data: AIConfig; ts: number }
  | { kind: 'channelUpsert'; uid: string; data: Channel; ts: number }
  | { kind: 'channelDelete'; uid: string; channelId: string; ts: number }
  | { kind: 'chatUpsert'; uid: string; data: ChatThread; ts: number }
  | { kind: 'chatDelete'; uid: string; chatId: string; ts: number };
