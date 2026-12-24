import dotenv from 'dotenv';
dotenv.config();

import express, { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const GEMINI_MODEL = 'gemini-3.5-flash-lite';

function getRequestApiKey(req: Request): string {
  const headerKey = req.header('x-gemini-api-key');
  if (typeof headerKey === 'string' && headerKey.trim().length > 10) {
    return headerKey.trim();
  }
  return (process.env.GEMINI_API_KEY || '').trim();
}

function createAiClient(apiKey: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

type CitationSource = {
  url: string;
  title?: string;
};

const VALID_DURATIONS = new Set(['6-8', '10-15', '15-30', '30-60']);

function sanitizeDomains(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const cleaned: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const normalized = item
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .replace(/^www\./, '')
      .replace(/\/.*$/, '')
      .replace(/[^a-z0-9.-]/g, '');
    if (normalized && normalized.includes('.') && !cleaned.includes(normalized)) {
      cleaned.push(normalized);
    }
  }
  return cleaned.slice(0, 12);
}

function extractCitations(interaction: unknown): CitationSource[] {
  const seen = new Set<string>();
  const sources: CitationSource[] = [];
  const steps = (interaction as { steps?: Array<Record<string, unknown>> })?.steps;
  if (!Array.isArray(steps)) return sources;

  for (const step of steps) {
    if (step?.type !== 'model_output' || !Array.isArray(step.content)) continue;
    for (const block of step.content as Array<Record<string, unknown>>) {
      if (block?.type !== 'text' || !Array.isArray(block.annotations)) continue;
      for (const ann of block.annotations as Array<Record<string, unknown>>) {
        if (ann?.type === 'url_citation' && typeof ann.url === 'string' && ann.url.startsWith('http')) {
          if (!seen.has(ann.url)) {
            seen.add(ann.url);
            sources.push({
              url: ann.url,
              title: typeof ann.title === 'string' ? ann.title : undefined,
            });
          }
        }
      }
    }
  }
  return sources.slice(0, 12);
}

function extractJsonObject<T>(rawText: string): T {
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new Error('Модель вернула пустой ответ.');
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
    throw new Error('Не удалось разобрать JSON из ответа модели.');
  }
}

function formatApiError(err: unknown, hasKey: boolean): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const upper = raw.toUpperCase();

  if (!hasKey) {
    return {
      status: 401,
      message: 'API-ключ Gemini не подключён. Добавьте свой бесплатный ключ в настройках аккаунта Vira.',
    };
  }
  if (
    upper.includes('API_KEY_INVALID') ||
    upper.includes('INVALID_ARGUMENT') && upper.includes('KEY') ||
    upper.includes('API KEY NOT VALID') ||
    upper.includes('PERMISSION_DENIED') ||
    upper.includes('UNAUTHENTICATED') ||
    upper.includes('403') ||
    upper.includes('401')
  ) {
    return {
      status: 401,
      message: 'Ключ Gemini не подходит или отключён. Проверьте, что вы скопировали ключ целиком из Google AI Studio.',
    };
  }
  if (upper.includes('RESOURCE_EXHAUSTED') || upper.includes('429')) {
    return {
      status: 429,
      message: 'Превышен лимит запросов бесплатного тарифа. Подождите минуту и повторите попытку.',
    };
  }
  if (upper.includes('NOT_FOUND') || upper.includes('404')) {
    return {
      status: 404,
      message: `Модель ${GEMINI_MODEL} временно недоступна для этого ключа.`,
    };
  }
  return {
    status: 500,
    message: `Ошибка генерации: ${raw}`,
  };
}

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 1): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const retryable = /500|503|504|ECONNRESET|ETIMEDOUT|fetch failed|UNAVAILABLE/i.test(msg);
      if (!retryable || attempt === maxRetries) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 650 * (attempt + 1)));
    }
  }
  throw lastError;
}

function durationGuidance(duration: string): string {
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

const app = express();
app.use(express.json({ limit: '2mb' }));

// Verify a user-provided Gemini API Key (BYOK)
app.post('/api/verify-key', async (req: Request, res: Response) => {
  const key = typeof req.body?.apiKey === 'string' ? req.body.apiKey.trim() : getRequestApiKey(req);
  if (!key || key.length < 15) {
    res.status(400).json({
      ok: false,
      error: 'Пожалуйста, вставьте корректный API-ключ из Google AI Studio (обычно начинается с AIza…).',
    });
    return;
  }

  try {
    const ai = createAiClient(key);
    const interaction = await ai.interactions.create({
      model: GEMINI_MODEL,
      input: 'Reply with a single word: OK',
      store: false,
    });
    const text = (interaction.output_text ?? '').trim();
    if (!text) {
      throw new Error('Empty verification response');
    }
    res.json({ ok: true, model: GEMINI_MODEL });
  } catch (err) {
    const formatted = formatApiError(err, true);
    res.status(formatted.status).json({ ok: false, error: formatted.message });
  }
});

app.post('/api/scout-channel', async (req: Request, res: Response) => {
  const apiKey = getRequestApiKey(req);
  if (!apiKey) {
    const formatted = formatApiError(new Error('Missing key'), false);
    res.status(formatted.status).json({ error: formatted.message });
    return;
  }

  try {
    const ai = createAiClient(apiKey);
    const niche = typeof req.body?.niche === 'string' ? req.body.niche.trim() : '';
    const language = typeof req.body?.language === 'string' && req.body.language.trim()
      ? req.body.language.trim()
      : 'Русский';
    const sources = sanitizeDomains(req.body?.sources);

    if (!niche || niche.length < 3) {
      res.status(400).json({ error: 'Введите идею или нишу канала (минимум 3 символа).' });
      return;
    }

    const activeSources = sources.length > 0 ? sources : ['youtube.com', 'instagram.com'];
    const siteOperators = activeSources.map((d) => `site:${d}`).join(' OR ');

    const prompt = `Проведи актуальную разведку трендов через Google Search в нише: "${niche}".
Язык контента будущего канала: ${language}.
Ищи форматы и триггеры удержания именно на этих площадках: ${activeSources.join(', ')} (ориентир запросов: ${siteOperators}).

Подготовь упаковку нового канала коротких вертикальных видео (Shorts / Reels).
Верни СТРОГО валидный JSON-объект без markdown-комментариев и лишнего текста вокруг, следующей структуры:
{
  "viralFormats": [
    {
      "title": "Название вирального формата (на языке: ${language})",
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
    "visualStyle": "Detailed English visual style prompt for 9:16 image/video generation in Google Flow / Whisk (style, lighting, camera, mood, subject treatment, strictly ending with 'vertical 9:16 composition, no text, no watermark')",
    "brandColor": "#FFD600",
    "avatarEmoji": "🔥"
  }
}

Требования:
- В "viralFormats" должно быть ровно 4–5 реальных сильных форматов с разных выбранных площадок.
- В "nameOptions" ровно 3 варианта (handle начинается с @, только латиница/цифры/точка/подчёркивание).
- "recommended.duration" — строго одно из значений: "6-8", "10-15", "15-30", "30-60".
- "recommended.brandColor" — яркий контрастный HEX-цвет для плашек обложек на тёмном фоне (например #FFD600, #FE2C55, #25F4EE, #22C55E, #A855F7, #F97316, #38BDF8).
- "recommended.visualStyle" — строго НА АНГЛИЙСКОМ языке, подробный стиль для бесплатных генераторов Google Flow / Whisk.`;

    const interaction = await withRetry(() =>
      ai.interactions.create({
        model: GEMINI_MODEL,
        system_instruction:
          'Ты — топовый продюсер коротких вертикальных видео (Shorts / Reels). Ты отвечаешь исключительно валидным JSON-объектом строго по заданной схеме.',
        input: prompt,
        tools: [{ type: 'google_search' }],
        store: false,
      })
    );

    const text = interaction.output_text ?? '';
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

    const citations = extractCitations(interaction);
    const recDuration =
      parsed.recommended?.duration && VALID_DURATIONS.has(parsed.recommended.duration)
        ? parsed.recommended.duration
        : '6-8';
    const recColor =
      typeof parsed.recommended?.brandColor === 'string' &&
      /^#[0-9a-fA-F]{6}$/.test(parsed.recommended.brandColor)
        ? parsed.recommended.brandColor.toUpperCase()
        : '#FFD600';

    res.json({
      viralFormats: Array.isArray(parsed.viralFormats) ? parsed.viralFormats.slice(0, 5) : [],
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
    });
  } catch (err) {
    const formatted = formatApiError(err, true);
    console.error('[scout-channel]', err instanceof Error ? err.message : 'Error');
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/find-ideas', async (req: Request, res: Response) => {
  const apiKey = getRequestApiKey(req);
  if (!apiKey) {
    const formatted = formatApiError(new Error('Missing key'), false);
    res.status(formatted.status).json({ error: formatted.message });
    return;
  }

  try {
    const ai = createAiClient(apiKey);
    const niche = typeof req.body?.niche === 'string' ? req.body.niche.trim() : '';
    const language = typeof req.body?.language === 'string' && req.body.language.trim()
      ? req.body.language.trim()
      : 'Русский';
    const sources = sanitizeDomains(req.body?.sources);
    const channelName = typeof req.body?.channelName === 'string' ? req.body.channelName.trim() : '';

    if (!niche) {
      res.status(400).json({ error: 'У активного канала не указана ниша.' });
      return;
    }

    const activeSources = sources.length > 0 ? sources : ['youtube.com', 'instagram.com'];
    const siteOperators = activeSources.map((d) => `site:${d}`).join(' OR ');

    const prompt = `Найди через Google Search 5 самых горячих и свежих трендовых идей для коротких видео (Shorts / Reels) строго под нишу: "${niche}"${channelName ? ` (канал "${channelName}")` : ''}.
Язык выдачи: ${language}.
Ищи тренды, боли аудитории, виральные обсуждения и темы СТРОГО на этих сайтах: ${activeSources.join(', ')} (ориентир запросов: ${siteOperators}).

Верни СТРОГО валидный JSON-объект без лишнего текста:
{
  "ideas": [
    {
      "topic": "Короткая конкретная тема / предмет серии (3–8 слов, готова для вставки в генератор сценария)",
      "hook": "Идея первого цепляющего кадра или фразы на 0–1.5 сек",
      "whyViral": "Почему эта тема сейчас залетает и удерживает досмотр",
      "sourceDomain": "Точный домен из списка (${activeSources.join(', ')})",
      "sourceTitle": "Краткое название тренда/обсуждения на источнике"
    }
  ]
}

Ровно 5 сильных, разных, небанальных идей. У каждой идеи в sourceDomain укажи конкретный домен из списка пользователя.`;

    const interaction = await withRetry(() =>
      ai.interactions.create({
        model: GEMINI_MODEL,
        system_instruction:
          'Ты — разведчик виральных трендов для сетки каналов коротких видео. Ты ищешь реальные свежие инфоповоды через Google Search и отвечаешь строго валидным JSON-объектом.',
        input: prompt,
        tools: [{ type: 'google_search' }],
        store: false,
      })
    );

    const text = interaction.output_text ?? '';
    const parsed = extractJsonObject<{
      ideas?: Array<{
        topic?: string;
        hook?: string;
        whyViral?: string;
        sourceDomain?: string;
        sourceTitle?: string;
      }>;
    }>(text);

    const citations = extractCitations(interaction);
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

    res.json({ ideas, citations });
  } catch (err) {
    const formatted = formatApiError(err, true);
    console.error('[find-ideas]', err instanceof Error ? err.message : 'Error');
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/generate-series', async (req: Request, res: Response) => {
  const apiKey = getRequestApiKey(req);
  if (!apiKey) {
    const formatted = formatApiError(new Error('Missing key'), false);
    res.status(formatted.status).json({ error: formatted.message });
    return;
  }

  try {
    const ai = createAiClient(apiKey);
    const topic = typeof req.body?.topic === 'string' ? req.body.topic.trim() : '';
    const durationRaw = typeof req.body?.duration === 'string' ? req.body.duration.trim() : '6-8';
    const duration = VALID_DURATIONS.has(durationRaw) ? durationRaw : '6-8';
    const niche = typeof req.body?.niche === 'string' ? req.body.niche.trim() : '';
    const language = typeof req.body?.language === 'string' && req.body.language.trim()
      ? req.body.language.trim()
      : 'Русский';
    const visualStyle = typeof req.body?.visualStyle === 'string' ? req.body.visualStyle.trim() : '';
    const handle = typeof req.body?.handle === 'string' ? req.body.handle.trim() : '';

    if (!topic || topic.length < 2) {
      res.status(400).json({ error: 'Введите тему или предмет серии.' });
      return;
    }

    const prompt = `Создай полный продакшн-пакет одной серии для коротких вертикальных видео (Shorts / Reels).
Канал: ${handle || 'Авторский канал'}
Ниша: ${niche || 'Развлекательный короткий контент'}
Язык сценария, субтитров и заголовков обложки: ${language}.
Тема / предмет серии: "${topic}".
Выбранная длительность: ${durationGuidance(duration)}
Базовый визуальный стиль канала (для промптов): ${visualStyle || 'Cinematic vertical 9:16 stylized visual, crisp rim lighting, shallow depth of field, vibrant colors, no text, no watermark'}.

Жёсткие требования:
1. "beats": разбивка СТРОГО под выбранную длительность (${duration} сек). Первый такт ОБЯЗАЛЬНО "0.0–1.5 сек" — жёсткий хук с мгновенным конфликтом/интригой. Последний такт — зацикленный панчлайн, который логически склеивается с первым кадром для повторного просмотра!
2. "retentionForecast": конкретный прогноз досмотров и почему зритель пересмотрит (например: "Оценка досмотра 78–92% благодаря…").
3. "imagePromptEn": подробный промпт СТРОГО НА АНГЛИЙСКОМ для фото-референса 9:16 в бесплатных сервисах Google Flow / Whisk. Опиши героя, мимику, позу, окружение, ракурс, свет и материалы под стиль канала. В конце добавь "vertical 9:16 aspect ratio, ultra-detailed, no text, no captions, no watermark".
4. "videoPromptEn": подробный промпт СТРОГО НА АНГЛИЙСКОМ для анимации видео 9:16 (Google Flow / Veo) строго под длительность ${duration} сек: движение камеры, переходы эмоций, жесты, lip-sync/action beats, физика и бесшовное возвращение позы в конце под луп.
5. "caption": готовый текст описания/субтитров (короткий, цепляющий, с 4–6 релевантными хэштегами).
6. "commentQuestion": один провокационный или вовлекающий триггерный вопрос в комментарии, чтобы спровоцировать споры/ответы.
7. "coverTitles": ровно 3 коротких ударных заголовка для обложки (по 2–5 слов каждый, легко читаются на превью 1080×1920, БЕЗ кавычек и точек в конце).`;

    const interaction = await withRetry(() =>
      ai.interactions.create({
        model: GEMINI_MODEL,
        system_instruction:
          'Ты — главный сценарист и арт-директор вирусных вертикальных видео. Пиши живо, без канцелярита и воды. Промпты imagePromptEn и videoPromptEn пиши исключительно на естественном богатом английском языке.',
        input: prompt,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              beats: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    timecode: { type: 'string', description: 'Таймкод, например 0.0–1.5 сек' },
                    role: { type: 'string', description: 'Роль такта: Хук / Развитие / Поворот / Луп-финал' },
                    voiceover: { type: 'string', description: 'Реплика / озвучка' },
                    visualAction: { type: 'string', description: 'Что происходит в кадре' },
                  },
                  required: ['timecode', 'role', 'voiceover', 'visualAction'],
                },
              },
              retentionForecast: { type: 'string', description: 'Прогноз досмотров и за счёт чего работает удержание' },
              imagePromptEn: { type: 'string', description: 'Detailed English 9:16 image reference prompt for Google Flow / Whisk without text' },
              videoPromptEn: { type: 'string', description: 'Detailed English 9:16 video animation prompt for Google Flow / Veo matching duration' },
              caption: { type: 'string', description: 'Текст для субтитров/описания с хэштегами' },
              commentQuestion: { type: 'string', description: 'Триггерный вопрос для комментариев' },
              coverTitles: {
                type: 'array',
                items: { type: 'string' },
                description: 'Ровно 3 коротких заголовка для обложки (2–5 слов)',
              },
            },
            required: [
              'beats',
              'retentionForecast',
              'imagePromptEn',
              'videoPromptEn',
              'caption',
              'commentQuestion',
              'coverTitles',
            ],
          },
        },
      })
    );

    const parsed = extractJsonObject<{
      beats?: Array<{ timecode: string; role: string; voiceover: string; visualAction: string }>;
      retentionForecast?: string;
      imagePromptEn?: string;
      videoPromptEn?: string;
      caption?: string;
      commentQuestion?: string;
      coverTitles?: string[];
    }>(interaction.output_text ?? '');

    res.json({
      id: `series-${Date.now()}`,
      topic,
      duration,
      createdAt: Date.now(),
      beats: Array.isArray(parsed.beats) ? parsed.beats : [],
      retentionForecast: String(parsed.retentionForecast || '').trim(),
      imagePromptEn: String(parsed.imagePromptEn || '').trim(),
      videoPromptEn: String(parsed.videoPromptEn || '').trim(),
      caption: String(parsed.caption || '').trim(),
      commentQuestion: String(parsed.commentQuestion || '').trim(),
      coverTitles: (Array.isArray(parsed.coverTitles) ? parsed.coverTitles : [])
        .map((t) => String(t).trim())
        .filter(Boolean)
        .slice(0, 3),
    });
  } catch (err) {
    const formatted = formatApiError(err, true);
    console.error('[generate-series]', err instanceof Error ? err.message : 'Error');
    res.status(formatted.status).json({ error: formatted.message });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  app.use((req, res, next) => {
    if (req.path === '/sw.js') {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.setHeader('Service-Worker-Allowed', '/');
    } else if (req.path === '/' || req.path === '/index.html') {
      res.setHeader('Cache-Control', 'no-cache');
    } else if (req.path.startsWith('/.well-known/')) {
      res.setHeader('Cache-Control', 'no-cache');
      if (req.path.endsWith('.json')) {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
      }
    }
    next();
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath, { dotfiles: 'allow' }));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Vira server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
