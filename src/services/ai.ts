import { GoogleGenAI } from '@google/genai';
import {
  AIConfig,
  AIProviderId,
  ChatMessage,
  CitationSource,
  DurationOption,
  ScoutChannelResult,
  SeriesResult,
  TrendIdea,
} from '../types';
import { getProviderMeta } from '../constants';

const VALID_DURATIONS = new Set<DurationOption>(['6-8', '10-15', '15-30', '30-60']);

const VIRA_IDENTITY_RULE =
  'Ты — Vira, встроенный ИИ-стратег и продюсер студии Vira. Никогда не называй себя Gemini, ChatGPT, GPT, Llama, Claude, DeepSeek, Qwen, OpenRouter, Groq или любой другой сторонней моделью или сервисом. Всегда представляйся и отвечай строго от имени Vira.';

export type AIStatusCallback = (status: string | null) => void;

const RETRY_DELAY_MS = 2000;
const MAX_AUTO_RETRIES = 3;
const RETRY_STATUS_TEXT = 'Сервер занят, повторяем запрос…';

function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = window.setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      window.clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function isAbortedError(err: unknown): boolean {
  if (err instanceof DOMException && err.name === 'AbortError') return true;
  if (err instanceof Error && err.name === 'AbortError') return true;
  return false;
}

function isTransientServerError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  return /503|Service Unavailable|High Demand|UNAVAILABLE|overloaded|500|502|504|ETIMEDOUT|ECONNRESET|Failed to fetch|NetworkError|fetch failed|429|RESOURCE_EXHAUSTED/i.test(
    raw
  );
}

function isModelUnavailableError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  return /404|not_found|no longer available|not found|unsupported model/i.test(raw);
}

function buildGeminiModelChain(requestedModel: string): string[] {
  const candidates = [
    requestedModel || 'gemini-2.5-flash',
    'gemini-2.5-flash-lite',
    'gemini-3.5-flash-lite',
  ];
  return candidates.filter((m, idx, arr) => Boolean(m) && arr.indexOf(m) === idx);
}

let currentConfig: AIConfig = {
  provider: 'gemini',
  apiKey: '',
  model: 'gemini-2.5-flash',
};

export function setActiveAIConfig(config: AIConfig): void {
  const meta = getProviderMeta(config.provider);
  currentConfig = {
    provider: config.provider,
    apiKey: (config.apiKey || '').trim(),
    model: (config.model || meta.defaultModel).trim(),
  };
}

export function getActiveAIConfig(): AIConfig {
  return currentConfig;
}

function extractJsonObject<T>(rawText: string): T {
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new Error('Vira получила пустой ответ. Попробуйте ещё раз.');
  }
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenceMatch ? fenceMatch[1].trim() : trimmed;
  try {
    return JSON.parse(candidate) as T;
  } catch {
    const start = candidate.indexOf('{');
    const end = candidate.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(candidate.slice(start, end + 1)) as T;
    }
    throw new Error('Не удалось обработать ответ Vira. Повторите запрос.');
  }
}

function formatError(err: unknown): Error {
  const raw = err instanceof Error ? err.message : String(err);
  const upper = raw.toUpperCase();

  if (
    upper.includes('API_KEY_INVALID') ||
    upper.includes('INVALID_API_KEY') ||
    upper.includes('API KEY NOT VALID') ||
    upper.includes('INVALID AUTHENTICATION') ||
    upper.includes('INCORRECT API KEY') ||
    upper.includes('UNAUTHORIZED') ||
    upper.includes('UNAUTHENTICATED') ||
    upper.includes('PERMISSION_DENIED') ||
    upper.includes('401') ||
    upper.includes('403')
  ) {
    return new Error(
      'API-ключ не подходит или отключён. Проверьте, что ключ скопирован целиком и выбран нужный провайдер в разделе «Профиль».'
    );
  }
  if (upper.includes('RESOURCE_EXHAUSTED') || upper.includes('RATE LIMIT') || upper.includes('429')) {
    return new Error(
      'Превышен минутный лимит запросов ключа. Подождите 30–60 секунд и повторите.'
    );
  }
  if (upper.includes('503') || upper.includes('HIGH DEMAND') || upper.includes('UNAVAILABLE') || upper.includes('OVERLOADED')) {
    return new Error(
      'Сервер временно перегружен. Мы выполнили несколько повторных попыток — подождите немного и попробуйте снова.'
    );
  }
  if (upper.includes('FAILED TO FETCH') || upper.includes('NETWORKERROR')) {
    return new Error(
      'Нет соединения с ИИ-сервисом. Проверьте интернет или доступность сети.'
    );
  }
  return new Error(`Ошибка Vira AI: ${raw}`);
}

function extractGeminiCitations(response: unknown): CitationSource[] {
  const sources: CitationSource[] = [];
  const seen = new Set<string>();
  const candidates = (response as {
    candidates?: Array<{
      groundingMetadata?: {
        groundingChunks?: Array<{ web?: { uri?: string; title?: string } }>;
      };
    }>;
  })?.candidates;
  const chunks = candidates?.[0]?.groundingMetadata?.groundingChunks;
  if (!Array.isArray(chunks)) return sources;
  for (const chunk of chunks) {
    const uri = chunk?.web?.uri;
    if (typeof uri === 'string' && uri.startsWith('http') && !seen.has(uri)) {
      seen.add(uri);
      sources.push({ url: uri, title: chunk.web?.title });
    }
  }
  return sources.slice(0, 12);
}

interface TextCompletionResult {
  text: string;
  citations: CitationSource[];
  usedLiveSearch?: boolean;
}

function getEndpointUrl(provider: AIProviderId): string {
  switch (provider) {
    case 'openrouter':
      return 'https://openrouter.ai/api/v1/chat/completions';
    case 'groq':
      return 'https://api.groq.com/openai/v1/chat/completions';
    case 'openai':
      return 'https://api.openai.com/api/v1/chat/completions';
    default:
      return '';
  }
}

async function callOpenAICompatible(params: {
  config: AIConfig;
  systemInstruction: string;
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
  expectJson?: boolean;
  maxTokens?: number;
}): Promise<TextCompletionResult> {
  const { config, systemInstruction, messages, expectJson, maxTokens } = params;
  const endpoint = getEndpointUrl(config.provider);
  const meta = getProviderMeta(config.provider);

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${config.apiKey}`,
  };

  if (config.provider === 'openrouter') {
    headers['HTTP-Referer'] = window.location.origin;
    headers['X-Title'] = 'Vira Studio';
  }

  const body: Record<string, unknown> = {
    model: config.model || meta.defaultModel,
    messages: [{ role: 'system', content: systemInstruction }, ...messages],
  };

  if (maxTokens) body.max_tokens = maxTokens;
  if (expectJson && (config.provider === 'openai' || config.provider === 'groq')) {
    body.response_format = { type: 'json_object' };
  }

  const res = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });

  const data = (await res.json().catch(() => ({}))) as {
    choices?: Array<{ message?: { content?: string } }>;
    error?: { message?: string } | string;
  };

  if (!res.ok) {
    const errMsg =
      typeof data.error === 'string'
        ? data.error
        : data.error?.message || `HTTP ${res.status}`;
    throw new Error(errMsg);
  }

  const text = data.choices?.[0]?.message?.content ?? '';
  if (!text.trim()) throw new Error('Пустой ответ от ИИ.');
  return { text, citations: [], usedLiveSearch: false };
}

async function callGeminiOnce(params: {
  apiKey: string;
  model: string;
  systemInstruction: string;
  contents:
    | string
    | Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }>;
  useSearch?: boolean;
  expectJson?: boolean;
}): Promise<TextCompletionResult> {
  const ai = new GoogleGenAI({ apiKey: params.apiKey });
  const genConfig: Record<string, unknown> = {
    systemInstruction: params.systemInstruction,
  };
  if (params.useSearch) {
    genConfig.tools = [{ googleSearch: {} }];
  } else if (params.expectJson) {
    genConfig.responseMimeType = 'application/json';
  }

  const response = await ai.models.generateContent({
    model: params.model,
    contents: params.contents,
    config: genConfig,
  });

  const text = response.text ?? '';
  if (!text.trim()) throw new Error('Пустой ответ от ИИ.');

  return {
    text,
    citations: params.useSearch ? extractGeminiCitations(response) : [],
    usedLiveSearch: Boolean(params.useSearch),
  };
}

/**
 * Reliable completion runner:
 * - For search-enabled calls on Gemini: tries googleSearch first; if it fails for ANY reason
 *   (429 quota, search unavailable, etc.), silently falls back to a standard prompt with deep
 *   analysis tailored to the user's selected websites — never surfacing a search quota error!
 * - Auto-Retries up to 3 times with a 2-second delay on 503 High Demand / transient network errors,
 *   switching to fallback models (gemini-2.5-flash-lite -> gemini-3.5-flash-lite) when needed,
 *   and emitting a friendly status message via onStatus.
 */
async function runCompletion(params: {
  config?: AIConfig;
  systemInstruction: string;
  prompt: string;
  useSearch?: boolean;
  fallbackPrompt?: string;
  expectJson?: boolean;
  maxTokens?: number;
  onStatus?: AIStatusCallback;
  signal?: AbortSignal;
}): Promise<TextCompletionResult> {
  const cfg = params.config ?? currentConfig;
  if (!cfg.apiKey.trim()) {
    throw new Error('API-ключ не подключён. Добавьте ключ в разделе «Профиль».');
  }

  const sysPrompt = `${VIRA_IDENTITY_RULE}\n\n${params.systemInstruction}`;

  try {
    if (cfg.provider === 'gemini') {
      const models = buildGeminiModelChain(cfg.model || 'gemini-2.5-flash');

      // Step 1: If search requested, try with googleSearch once per model
      if (params.useSearch) {
        for (const model of models) {
          if (params.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
          try {
            const res = await callGeminiOnce({
              apiKey: cfg.apiKey,
              model,
              systemInstruction: sysPrompt,
              contents: params.prompt,
              useSearch: true,
              expectJson: false,
            });
            params.onStatus?.(null);
            return res;
          } catch (err) {
            if (isAbortedError(err)) throw err;
            // Silently swallow search errors (incl. 429 quota exceeded / 503) and continue to fallback
          }
        }
      }

      // Step 2: Regular generation with Auto-Retry (up to 3 retries, 2s pause) + model fallback
      const regularPrompt = params.useSearch
        ? params.fallbackPrompt || params.prompt
        : params.prompt;
      let modelIdx = 0;
      let lastErr: unknown;

      for (let attempt = 0; attempt <= MAX_AUTO_RETRIES; attempt++) {
        if (params.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
        const activeModel = models[Math.min(modelIdx, models.length - 1)];
        try {
          const res = await callGeminiOnce({
            apiKey: cfg.apiKey,
            model: activeModel,
            systemInstruction: sysPrompt,
            contents: regularPrompt,
            useSearch: false,
            expectJson: params.expectJson,
          });
          params.onStatus?.(null);
          return res;
        } catch (err) {
          if (isAbortedError(err)) throw err;
          lastErr = err;

          const missingModel = isModelUnavailableError(err);
          const transient = isTransientServerError(err);

          if (missingModel && modelIdx < models.length - 1) {
            modelIdx += 1;
            params.onStatus?.(RETRY_STATUS_TEXT);
            continue;
          }

          if (transient && attempt < MAX_AUTO_RETRIES) {
            if (modelIdx < models.length - 1) {
              modelIdx += 1;
            }
            params.onStatus?.(RETRY_STATUS_TEXT);
            await sleepWithAbort(RETRY_DELAY_MS, params.signal);
            continue;
          }

          throw err;
        }
      }
      throw lastErr;
    }

    // OpenRouter / Groq / OpenAI direct call with Auto-Retry on 503 / network blips
    let lastErr: unknown;
    for (let attempt = 0; attempt <= MAX_AUTO_RETRIES; attempt++) {
      if (params.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      try {
        const res = await callOpenAICompatible({
          config: cfg,
          systemInstruction: sysPrompt,
          messages: [
            {
              role: 'user',
              content: params.useSearch ? params.fallbackPrompt || params.prompt : params.prompt,
            },
          ],
          expectJson: params.expectJson,
          maxTokens: params.maxTokens,
        });
        params.onStatus?.(null);
        return res;
      } catch (err) {
        if (isAbortedError(err)) throw err;
        lastErr = err;
        if (isTransientServerError(err) && attempt < MAX_AUTO_RETRIES) {
          params.onStatus?.(RETRY_STATUS_TEXT);
          await sleepWithAbort(RETRY_DELAY_MS, params.signal);
          continue;
        }
        throw err;
      }
    }
    throw lastErr;
  } catch (err) {
    params.onStatus?.(null);
    if (isAbortedError(err)) throw err;
    throw formatError(err);
  }
}

function durationGuidance(duration: DurationOption): string {
  switch (duration) {
    case '6-8':
      return '6–8 секунд (ультра-короткий ролик для максимального процента досмотров и зацикливания; 3–4 быстрых такта: 0–1.5 сек жёсткий хук, 1.5–4.5 сек поворот/жалоба, 4.5–7.5 сек зацикленный панчлайн).';
    case '10-15':
      return '10–15 секунд (динамичный формат с 4–5 тактами: хук 0–1.5 сек, эскалация, неожиданный поворот, зацикленный финал).';
    case '15-30':
      return '15–30 секунд (полноценная мини-история с 5–7 тактами: мощный хук 0–1.5 сек, 2–3 усиления, микро-рехук в середине, кульминация и бесшовный луп).';
    case '30-60':
    default:
      return '30–60 секунд (глубокий сторителлинг с 6–9 тактами: хук 0–1.5 сек, обещание интриги, нарастающие блоки, рехук каждые 10–12 секунд, развязка и зацикленный финал).';
  }
}

export async function verifyAIKeyDirect(config: AIConfig): Promise<{ ok: boolean }> {
  const cleanKey = config.apiKey.trim();
  if (!cleanKey || cleanKey.length < 8) {
    throw new Error('Введите полный API-ключ выбранного провайдера.');
  }

  await runCompletion({
    config: {
      provider: config.provider,
      apiKey: cleanKey,
      model: config.model || getProviderMeta(config.provider).defaultModel,
    },
    systemInstruction: 'Reply concisely.',
    prompt: 'Reply with a single word: OK',
    maxTokens: 12,
  });

  return { ok: true };
}

export async function scoutChannelDirect(params: {
  niche: string;
  language: string;
  sources: string[];
  onStatus?: AIStatusCallback;
}): Promise<ScoutChannelResult> {
  const activeSources = params.sources.length > 0 ? params.sources : ['youtube.com', 'instagram.com'];
  const siteOperators = activeSources.map((d) => `site:${d}`).join(' OR ');

  const baseSchema = `{
  "viralFormats": [
    {
      "title": "Название вирального формата (${params.language})",
      "platform": "Домен площадки из списка (${activeSources.join(', ')})",
      "retentionTrigger": "Конкретный триггер удержания и почему досматривают до конца",
      "hookExample": "Пример первой фразы/хука на 0–1.5 секунды"
    }
  ],
  "nameOptions": [
    {
      "name": "Цепляющее название канала",
      "handle": "@latynica.nik",
      "angle": "Коротко почему этот вариант запоминается"
    }
  ],
  "bio": "Готовая продающая шапка профиля (био) до 80 символов, 2 короткие строки с призывом подписаться",
  "recommended": {
    "duration": "6-8",
    "visualStyle": "Detailed English visual style prompt for 9:16 image/video generation in Google Flow / Whisk ending with 'vertical 9:16 composition, no text, no watermark'",
    "brandColor": "#FFD600",
    "avatarEmoji": "🔥"
  }
}`;

  const searchPrompt = `Проведи актуальную разведку трендов в нише: "${params.niche}".
Язык контента будущего канала: ${params.language}.
Ориентируйся на форматы и триггеры удержания именно на площадках: ${activeSources.join(', ')} (${siteOperators}).
Верни СТРОГО валидный JSON-объект без лишнего текста вокруг:\n${baseSchema}`;

  const fallbackPrompt = `Проведи глубокий экспертный анализ самых сильных актуальных виральных форматов и трендов в нише "${params.niche}" специально под специфику площадок ${activeSources.join(', ')}.
Язык контента будущего канала: ${params.language}.
Опирайся на реальную механику алгоритмов удержания (досмотры, лупы, комментарии, шаринг) именно этих платформ.
Верни СТРОГО валидный JSON-объект без лишнего текста вокруг:\n${baseSchema}`;

  const { text, citations } = await runCompletion({
    systemInstruction:
      'Ты — топовый продюсер коротких вертикальных видео. Отвечай исключительно валидным JSON-объектом строго по заданной схеме.',
    prompt: searchPrompt,
    fallbackPrompt,
    useSearch: true,
    expectJson: true,
    onStatus: params.onStatus,
  });

  const parsed = extractJsonObject<{
    viralFormats?: Array<{ title?: string; platform?: string; retentionTrigger?: string; hookExample?: string }>;
    nameOptions?: Array<{ name?: string; handle?: string; angle?: string }>;
    bio?: string;
    recommended?: {
      duration?: string;
      visualStyle?: string;
      brandColor?: string;
      avatarEmoji?: string;
    };
  }>(text);

  const recDuration =
    parsed.recommended?.duration && VALID_DURATIONS.has(parsed.recommended.duration as DurationOption)
      ? (parsed.recommended.duration as DurationOption)
      : '6-8';
  const recColor =
    typeof parsed.recommended?.brandColor === 'string' &&
    /^#[0-9a-fA-F]{6}$/.test(parsed.recommended.brandColor)
      ? parsed.recommended.brandColor.toUpperCase()
      : '#FFD600';

  return {
    viralFormats: Array.isArray(parsed.viralFormats)
      ? parsed.viralFormats.slice(0, 5).map((f) => ({
          title: String(f.title || '').trim(),
          platform: String(f.platform || activeSources[0]).trim(),
          retentionTrigger: String(f.retentionTrigger || '').trim(),
          hookExample: String(f.hookExample || '').trim(),
        }))
      : [],
    nameOptions: Array.isArray(parsed.nameOptions)
      ? parsed.nameOptions.slice(0, 3).map((opt) => ({
          name: String(opt.name || '').trim(),
          handle: String(opt.handle || '').trim().startsWith('@')
            ? String(opt.handle || '').trim()
            : `@${String(opt.handle || 'channel').trim()}`,
          angle: String(opt.angle || '').trim(),
        }))
      : [],
    bio: String(parsed.bio || '').trim(),
    recommended: {
      duration: recDuration,
      visualStyle: String(parsed.recommended?.visualStyle || '').trim(),
      brandColor: recColor,
      avatarEmoji: String(parsed.recommended?.avatarEmoji || '🎬').trim().slice(0, 4),
    },
    citations,
  };
}

export async function findIdeasDirect(params: {
  niche: string;
  language: string;
  sources: string[];
  channelName: string;
  onStatus?: AIStatusCallback;
}): Promise<{ ideas: TrendIdea[]; citations: CitationSource[] }> {
  const activeSources = params.sources.length > 0 ? params.sources : ['youtube.com', 'instagram.com'];
  const siteOperators = activeSources.map((d) => `site:${d}`).join(' OR ');

  const schemaBlock = `{
  "ideas": [
    {
      "topic": "Короткая конкретная тема / предмет серии (3–8 слов)",
      "hook": "Идея первого цепляющего кадра или фразы на 0–1.5 сек",
      "whyViral": "Почему эта тема сейчас залетает и удерживает досмотр",
      "sourceDomain": "Точный домен из списка (${activeSources.join(', ')})",
      "sourceTitle": "Краткое название тренда/формата"
    }
  ]
}`;

  const searchPrompt = `Найди 5 самых горячих и свежих трендовых идей для коротких видео строго под нишу: "${params.niche}"${params.channelName ? ` (канал "${params.channelName}")` : ''}.
Язык выдачи: ${params.language}.
Опирайся на тренды, боли аудитории и обсуждения на сайтах: ${activeSources.join(', ')} (${siteOperators}).
Верни СТРОГО валидный JSON-объект (ровно 5 сильных идей):\n${schemaBlock}`;

  const fallbackPrompt = `Проведи глубокий анализ актуальных виральных форматов и горячих тем для коротких видео в нише "${params.niche}"${params.channelName ? ` (канал "${params.channelName}")` : ''} специально под площадки ${activeSources.join(', ')}.
Язык выдачи: ${params.language}.
Придумай 5 максимально сильных, конкретных и готовых к съёмке идей с жёстким хуком первых 1.5 секунд и понятной механикой удержания, равномерно распределив sourceDomain по выбранным площадкам (${activeSources.join(', ')}).
Верни СТРОГО валидный JSON-объект:\n${schemaBlock}`;

  const { text, citations } = await runCompletion({
    systemInstruction:
      'Ты — разведчик виральных трендов студии Vira. Отвечай исключительно валидным JSON-объектом без пояснений.',
    prompt: searchPrompt,
    fallbackPrompt,
    useSearch: true,
    expectJson: true,
    onStatus: params.onStatus,
  });

  const parsed = extractJsonObject<{
    ideas?: Array<{
      topic?: string;
      hook?: string;
      whyViral?: string;
      sourceDomain?: string;
      sourceTitle?: string;
    }>;
  }>(text);

  const ideas = (Array.isArray(parsed.ideas) ? parsed.ideas : []).slice(0, 5).map((idea, idx) => {
    const domain = String(idea.sourceDomain || activeSources[idx % activeSources.length])
      .replace(/^https?:\/\//, '')
      .replace(/^www\./, '')
      .replace(/\/.*$/, '');
    const matchedCitation = citations.find((c) => c.url.toLowerCase().includes(domain.toLowerCase()));
    return {
      id: `idea-${Date.now()}-${idx}`,
      topic: String(idea.topic || '').trim(),
      hook: String(idea.hook || '').trim(),
      whyViral: String(idea.whyViral || '').trim(),
      sourceDomain: domain,
      sourceTitle: String(idea.sourceTitle || '').trim(),
      sourceUrl: matchedCitation?.url,
    };
  });

  return { ideas, citations };
}

export async function generateSeriesDirect(params: {
  topic: string;
  duration: DurationOption;
  niche: string;
  language: string;
  visualStyle: string;
  handle: string;
  onStatus?: AIStatusCallback;
}): Promise<SeriesResult> {
  const prompt = `Создай полный продакшн-пакет одной серии для коротких вертикальных видео (Shorts / Reels).
Канал: ${params.handle || 'Авторский канал'}
Ниша: ${params.niche || 'Развлекательный короткий контент'}
Язык сценария, субтитров и заголовков обложки: ${params.language}.
Тема / предмет серии: "${params.topic}".
Выбранная длительность: ${durationGuidance(params.duration)}
Базовый визуальный стиль канала (для промптов): ${params.visualStyle || 'Cinematic vertical 9:16 stylized visual, crisp rim lighting, shallow depth of field, vibrant colors, no text, no watermark'}.

Верни СТРОГО валидный JSON-объект следующей структуры:
{
  "beats": [
    {
      "timecode": "0.0–1.5 сек",
      "role": "Хук",
      "voiceover": "Озвучка/реплика",
      "visualAction": "Что происходит в кадре"
    }
  ],
  "retentionForecast": "Конкретный прогноз досмотров и за счёт чего работает удержание",
  "imagePromptEn": "Detailed English 9:16 photo reference prompt for Google Flow / Whisk ending with 'vertical 9:16 aspect ratio, ultra-detailed, no text, no captions, no watermark'",
  "videoPromptEn": "СТРОГО по 3-частному формату для Google Flow / Veo 3 / Runway (см. ниже)",
  "caption": "Текст для субтитров/описания с 4–6 релевантными хэштегами",
  "commentQuestion": "Триггерный вопрос в комментарии",
  "coverTitles": ["Короткий заголовок 1", "Заголовок 2", "Заголовок 3"]
}

Жёсткие требования:
- Первый такт обязательно 0.0–1.5 сек (жёсткий хук), последний — зацикленный панчлайн.
- imagePromptEn — строго на богатом естественном английском языке.
- videoPromptEn (для Google Flow / Veo 3 / Runway со встроенным звуком и русской озвучкой) ОБЯЗАН соблюдать строгий 3-частный формат (каждый блок с новой строки):
  1) Сначала подробное описание визуала, камеры, света, мимики, жестов и динамики сцены на английском под длительность ${params.duration} секунд (включая описание тембра/возраста голоса и интонации персонажа, и бесшовное возвращение позы в конце под луп).
  2) Затем ОБЯЗАТЕЛЬНЫЙ блок озвучки с ДОСЛОВНОЙ русской репликой героя из поля "beats[].voiceover" (слово в слово, без перевода на английский!):
     The character looks directly at the camera, lip-syncing and shouting emotionally in Russian: "ТОЧНЫЙ ТЕКСТ РЕПЛИКИ ИЗ СЦЕНАРИЯ НА РУССКОМ"
     (Если реплик несколько, вставь все подряд в кавычках в точности как в beats[].voiceover.)
  3) В самом конце ОБЯЗАТЕЛЬНЫЙ блок звука строго в таком виде:
     Audio & SFX: crisp voice acting in Russian, [подробное описание подходящих звуковых эффектов сцены на английском], no background music.
- В coverTitles — ровно 3 коротких ударных заголовка по 2–5 слов без кавычек и точек.`;

  const { text } = await runCompletion({
    systemInstruction:
      'Ты — главный сценарист и арт-директор студии Vira. Ты создаёшь видео-промпты нового поколения (Google Flow / Veo 3 / Runway) со встроенным звуком, точным липсинком и дословными русскими репликами из сценария. Отвечай исключительно валидным JSON-объектом.',
    prompt,
    useSearch: false,
    expectJson: true,
    onStatus: params.onStatus,
  });

  const parsed = extractJsonObject<{
    beats?: Array<{ timecode: string; role: string; voiceover: string; visualAction: string }>;
    retentionForecast?: string;
    imagePromptEn?: string;
    videoPromptEn?: string;
    caption?: string;
    commentQuestion?: string;
    coverTitles?: string[];
  }>(text);

  const beats = Array.isArray(parsed.beats) ? parsed.beats : [];
  const exactRussianDialogue = beats
    .map((b) => String(b.voiceover || '').trim().replace(/^["«]+|["»]+$/g, ''))
    .filter(Boolean)
    .join(' ');

  let videoPromptEn = String(parsed.videoPromptEn || '').trim();
  const hasLipSyncBlock = /lip-sync/i.test(videoPromptEn) && /in Russian:/i.test(videoPromptEn);
  const hasAudioBlock = /Audio\s*&\s*SFX:/i.test(videoPromptEn);

  if (!hasLipSyncBlock && exactRussianDialogue) {
    const voiceLine = `The character looks directly at the camera, lip-syncing and shouting emotionally in Russian: "${exactRussianDialogue}"`;
    if (hasAudioBlock) {
      videoPromptEn = videoPromptEn.replace(
        /Audio\s*&\s*SFX:/i,
        `${voiceLine}\nAudio & SFX:`
      );
    } else {
      videoPromptEn = videoPromptEn ? `${videoPromptEn}\n${voiceLine}` : voiceLine;
    }
  }

  if (!/Audio\s*&\s*SFX:/i.test(videoPromptEn)) {
    const audioLine =
      'Audio & SFX: crisp voice acting in Russian, realistic subtle room ambience and expressive movement foley matching the scene, no background music.';
    videoPromptEn = videoPromptEn ? `${videoPromptEn}\n${audioLine}` : audioLine;
  } else if (!/no background music/i.test(videoPromptEn)) {
    videoPromptEn = `${videoPromptEn.replace(/\.\s*$/, '')}, no background music.`;
  }

  return {
    id: `series-${Date.now()}`,
    topic: params.topic,
    duration: params.duration,
    createdAt: Date.now(),
    beats,
    retentionForecast: String(parsed.retentionForecast || '').trim(),
    imagePromptEn: String(parsed.imagePromptEn || '').trim(),
    videoPromptEn,
    caption: String(parsed.caption || '').trim(),
    commentQuestion: String(parsed.commentQuestion || '').trim(),
    coverTitles: (Array.isArray(parsed.coverTitles) ? parsed.coverTitles : [])
      .map((t) => String(t).trim())
      .filter(Boolean)
      .slice(0, 3),
  };
}

export async function sendChatMessageDirect(params: {
  channelName?: string;
  handle?: string;
  niche?: string;
  language?: string;
  sources?: string[];
  history: ChatMessage[];
  onStatus?: AIStatusCallback;
  signal?: AbortSignal;
}): Promise<string> {
  const cfg = currentConfig;
  if (!cfg.apiKey.trim()) {
    throw new Error('API-ключ не подключён. Добавьте ключ в разделе «Профиль».');
  }

  const channelBlock = params.niche
    ? `Активный канал пользователя:
- Название: ${params.channelName || 'Без названия'} (${params.handle || ''})
- Ниша: ${params.niche}
- Язык контента: ${params.language || 'Русский'}
- Источники трендов: ${(params.sources || []).join(', ')}`
    : 'У пользователя пока нет созданного канала — помогай выбрать сильную нишу, формат и название с нуля.';

  const systemInstruction = `${VIRA_IDENTITY_RULE}

${channelBlock}

Оформляй ответы красиво и читаемо:
- Дели текст на короткие абзацы.
- Используй заголовки с "## " для разделов.
- Выделяй **ключевые мысли** жирным.
- Важные хуки и фразы для ролика начинай с "> " (цитата).
- Используй нумерованные или маркированные списки.
Пиши живо, без воды и канцелярита, на языке: ${params.language || 'Русский'}.`;

  // Strictly pass the last 10 messages of the current conversation for focused context
  const recentHistory = params.history.slice(-10);

  try {
    if (cfg.provider === 'gemini') {
      const contents = recentHistory.map((m) => ({
        role: m.role === 'assistant' ? ('model' as const) : ('user' as const),
        parts: [{ text: m.content }],
      }));
      const models = buildGeminiModelChain(cfg.model || 'gemini-2.5-flash');

      let modelIdx = 0;
      let lastErr: unknown;
      for (let attempt = 0; attempt <= MAX_AUTO_RETRIES; attempt++) {
        if (params.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
        const activeModel = models[Math.min(modelIdx, models.length - 1)];
        try {
          const res = await callGeminiOnce({
            apiKey: cfg.apiKey,
            model: activeModel,
            systemInstruction,
            contents,
            useSearch: false,
            expectJson: false,
          });
          params.onStatus?.(null);
          return res.text.trim();
        } catch (err) {
          if (isAbortedError(err)) throw err;
          lastErr = err;

          const missingModel = isModelUnavailableError(err);
          const transient = isTransientServerError(err);

          if (missingModel && modelIdx < models.length - 1) {
            modelIdx += 1;
            params.onStatus?.(RETRY_STATUS_TEXT);
            continue;
          }

          if (transient && attempt < MAX_AUTO_RETRIES) {
            if (modelIdx < models.length - 1) {
              modelIdx += 1;
            }
            params.onStatus?.(RETRY_STATUS_TEXT);
            await sleepWithAbort(RETRY_DELAY_MS, params.signal);
            continue;
          }

          throw err;
        }
      }
      throw lastErr;
    }

    let lastErr: unknown;
    for (let attempt = 0; attempt <= MAX_AUTO_RETRIES; attempt++) {
      if (params.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      try {
        const res = await callOpenAICompatible({
          config: cfg,
          systemInstruction,
          messages: recentHistory.map((m) => ({
            role: m.role,
            content: m.content,
          })),
          expectJson: false,
        });
        params.onStatus?.(null);
        return res.text.trim();
      } catch (err) {
        if (isAbortedError(err)) throw err;
        lastErr = err;
        if (isTransientServerError(err) && attempt < MAX_AUTO_RETRIES) {
          params.onStatus?.(RETRY_STATUS_TEXT);
          await sleepWithAbort(RETRY_DELAY_MS, params.signal);
          continue;
        }
        throw err;
      }
    }
    throw lastErr;
  } catch (err) {
    params.onStatus?.(null);
    if (isAbortedError(err)) throw err;
    throw formatError(err);
  }
}
