import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Use ultra-fast low-latency model for instant tap-to-translate and OCR
const FAST_MODEL = 'gemini-3.5-flash-lite';

const apiKey = process.env.GEMINI_API_KEY;
const ai = apiKey
  ? new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

interface TranslateRequest {
  selectedText: string;
  contextSentence: string;
  selectionType: 'word' | 'phrase' | 'sentence';
  targetLang: string;
  sourceLangHint?: string;
}

interface QuickTranslationResult {
  translation: string;
  detectedLang: string;
  detectedLangName: string;
}

interface WordDetailsResult {
  literal: string;
  partOfSpeech: string;
  baseForm: string;
  pronunciation: string;
  note: string;
  synonyms: string[];
}

interface OcrRequest {
  imageBase64: string;
  mimeType: string;
}

// Fast in-memory LRU caches
function createLRU<T>(limit: number) {
  const map = new Map<string, T>();
  return {
    get(key: string): T | undefined {
      const val = map.get(key);
      if (val !== undefined) {
        map.delete(key);
        map.set(key, val);
      }
      return val;
    },
    set(key: string, val: T) {
      if (map.has(key)) {
        map.delete(key);
      } else if (map.size >= limit) {
        const oldest = map.keys().next().value;
        if (oldest !== undefined) map.delete(oldest);
      }
      map.set(key, val);
    },
  };
}

const quickCache = createLRU<QuickTranslationResult>(1000);
const detailsCache = createLRU<WordDetailsResult>(600);

const TARGET_LANG_LABELS: Record<string, string> = {
  ar: 'Arabic (العربية الفصحى السلسة)',
  en: 'English',
  fr: 'French (Français)',
};

const QUICK_SCHEMA = {
  type: 'object',
  properties: {
    translation: {
      type: 'string',
      description: 'Accurate, natural contextual translation of ONLY selectedText.',
    },
    detectedLang: {
      type: 'string',
      description: 'Two-letter ISO 639-1 source language code (e.g. en, fr, es, de).',
    },
    detectedLangName: {
      type: 'string',
      description: 'Short source language name in the target language (e.g. الإنجليزية، الفرنسية).',
    },
  },
  required: ['translation', 'detectedLang', 'detectedLangName'],
};

const DETAILS_SCHEMA = {
  type: 'object',
  properties: {
    literal: {
      type: 'string',
      description: 'Alternate dictionary meaning if helpful, otherwise empty string.',
    },
    partOfSpeech: {
      type: 'string',
      description: 'Grammatical role in the target language (e.g. اسم، فعل، صفة، تعبير اصطلاحي، جملة).',
    },
    baseForm: {
      type: 'string',
      description: 'Dictionary root/lemma in the source language. Empty string if same or if sentence.',
    },
    pronunciation: {
      type: 'string',
      description: 'Concise IPA pronunciation guide for words/short phrases. Empty string for long sentences.',
    },
    note: {
      type: 'string',
      description: 'One concise contextual tip in the target language (max 14 words). Empty string if straightforward.',
    },
    synonyms: {
      type: 'array',
      items: { type: 'string' },
      description: 'Up to 3 concise equivalent translations in the target language. Empty array for full sentences.',
    },
  },
  required: ['literal', 'partOfSpeech', 'baseForm', 'pronunciation', 'note', 'synonyms'],
};

const OCR_SCHEMA = {
  type: 'object',
  properties: {
    text: {
      type: 'string',
      description: 'Exact verbatim text extracted from the image in its original language, preserving paragraph breaks. Empty string if no readable text.',
    },
    detectedLang: {
      type: 'string',
      description: 'Two-letter ISO 639-1 code of the extracted text language (e.g. en, fr, ar, es, de).',
    },
    detectedLangName: {
      type: 'string',
      description: 'Language name written in Arabic (e.g. الإنجليزية، الفرنسية، العربية).',
    },
  },
  required: ['text', 'detectedLang', 'detectedLangName'],
};

function sanitizeString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function handleApiError(res: express.Response, err: unknown, fallbackMessage: string) {
  const message = err instanceof Error ? err.message : String(err);
  console.error('API error:', message);

  if (/403|PERMISSION_DENIED|API_KEY_INVALID/i.test(message)) {
    res.status(403).json({
      error: 'تعذّر التحقق من مفتاح الذكاء الاصطناعي. يرجى مراجعة الإعدادات > Secrets.',
    });
    return;
  }
  if (/429|RESOURCE_EXHAUSTED|quota/i.test(message)) {
    res.status(429).json({
      error: 'تم تجاوز حد الطلبات مؤقتاً. انتظر لحظة ثم حاول مجدداً.',
    });
    return;
  }
  res.status(500).json({ error: fallbackMessage });
}

async function callFastJson(systemInstruction: string, input: Parameters<NonNullable<typeof ai>['interactions']['create']>[0]['input'], schema: Record<string, unknown>) {
  if (!ai) {
    throw new Error('GEMINI_NOT_CONFIGURED');
  }

  let lastError: unknown;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const interaction = await ai.interactions.create({
        model: FAST_MODEL,
        system_instruction: systemInstruction,
        input,
        generation_config: {
          thinking_level: 'minimal',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema,
        },
        store: false,
      });
      const raw = interaction.output_text?.trim() || '';
      if (!raw) throw new Error('EMPTY_MODEL_RESPONSE');
      return JSON.parse(raw) as Record<string, unknown>;
    } catch (err) {
      lastError = err;
      if (attempt < 2) {
        await new Promise((r) => setTimeout(r, 200));
      }
    }
  }
  throw lastError ?? new Error('MODEL_CALL_FAILED');
}

const app = express();
app.use(express.json({ limit: '15mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, configured: Boolean(ai), model: FAST_MODEL });
});

// Stage 1: Ultra-fast concise contextual translation ONLY
app.post('/api/translate', async (req, res) => {
  try {
    if (!ai) {
      res.status(503).json({
        error: 'خدمة الذكاء الاصطناعي غير مهيأة حالياً. يرجى التحقق من مفتاح GEMINI_API_KEY.',
      });
      return;
    }

    const body = req.body as Partial<TranslateRequest> | undefined;
    const selectedText = sanitizeString(body?.selectedText, 1200);
    const contextSentence = sanitizeString(body?.contextSentence, 1800);
    const selectionType: 'word' | 'phrase' | 'sentence' =
      body?.selectionType === 'sentence'
        ? 'sentence'
        : body?.selectionType === 'phrase'
          ? 'phrase'
          : 'word';
    const targetLangCode =
      body?.targetLang && TARGET_LANG_LABELS[body.targetLang] ? body.targetLang : 'ar';
    const sourceLangHint = sanitizeString(body?.sourceLangHint, 32);

    if (!selectedText) {
      res.status(400).json({ error: 'لم يتم تحديد أي نص للترجمة.' });
      return;
    }

    const cacheKey = `${targetLangCode}::${selectionType}::${selectedText.toLowerCase()}::${contextSentence.slice(0, 180).toLowerCase()}`;
    const cached = quickCache.get(cacheKey);
    if (cached) {
      res.json({ ...cached, cached: true });
      return;
    }

    const systemInstruction = `Translate ONLY "selectedText" into ${TARGET_LANG_LABELS[targetLangCode]}. Never translate the rest of "contextSentence" when selectionType is "word" or "phrase". Use context strictly to pick the exact contextual meaning. Be ultra-accurate, concise, and natural.`;
    const userPrompt = `type:${selectionType}${sourceLangHint && sourceLangHint !== 'auto' ? ` src:${sourceLangHint}` : ''}\nselectedText: """${selectedText}"""\ncontextSentence: """${contextSentence || selectedText}"""`;

    const parsed = await callFastJson(systemInstruction, userPrompt, QUICK_SCHEMA);

    const result: QuickTranslationResult = {
      translation: sanitizeString(parsed.translation, 1800) || selectedText,
      detectedLang: sanitizeString(parsed.detectedLang, 12) || 'en',
      detectedLangName: sanitizeString(parsed.detectedLangName, 40) || 'لغة أجنبية',
    };

    quickCache.set(cacheKey, result);
    res.json({ ...result, cached: false });
  } catch (err) {
    handleApiError(res, err, 'حدث خطأ أثناء الترجمة. تأكد من الاتصال بالإنترنت وحاول مرة أخرى.');
  }
});

// Stage 2: Optional on-demand linguistic details (pronunciation, lemma, synonyms, note)
app.post('/api/details', async (req, res) => {
  try {
    if (!ai) {
      res.status(503).json({
        error: 'خدمة الذكاء الاصطناعي غير مهيأة حالياً.',
      });
      return;
    }

    const body = req.body as Partial<TranslateRequest> | undefined;
    const selectedText = sanitizeString(body?.selectedText, 1200);
    const contextSentence = sanitizeString(body?.contextSentence, 1800);
    const selectionType: 'word' | 'phrase' | 'sentence' =
      body?.selectionType === 'sentence'
        ? 'sentence'
        : body?.selectionType === 'phrase'
          ? 'phrase'
          : 'word';
    const targetLangCode =
      body?.targetLang && TARGET_LANG_LABELS[body.targetLang] ? body.targetLang : 'ar';

    if (!selectedText) {
      res.status(400).json({ error: 'لم يتم تحديد أي نص.' });
      return;
    }

    const cacheKey = `${targetLangCode}::${selectionType}::${selectedText.toLowerCase()}::${contextSentence.slice(0, 180).toLowerCase()}`;
    const cached = detailsCache.get(cacheKey);
    if (cached) {
      res.json({ ...cached, cached: true });
      return;
    }

    const systemInstruction = `You are a concise lexicographer. Provide brief linguistic metadata for "selectedText" as used in "contextSentence", with explanations written in ${TARGET_LANG_LABELS[targetLangCode]}. Keep every field short and accurate.`;
    const userPrompt = `type:${selectionType}\nselectedText: """${selectedText}"""\ncontextSentence: """${contextSentence || selectedText}"""`;

    const parsed = await callFastJson(systemInstruction, userPrompt, DETAILS_SCHEMA);

    const details: WordDetailsResult = {
      literal: sanitizeString(parsed.literal, 300),
      partOfSpeech: sanitizeString(parsed.partOfSpeech, 60),
      baseForm: sanitizeString(parsed.baseForm, 100),
      pronunciation: sanitizeString(parsed.pronunciation, 120),
      note: sanitizeString(parsed.note, 240),
      synonyms: Array.isArray(parsed.synonyms)
        ? parsed.synonyms
            .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
            .map((s) => s.trim().slice(0, 60))
            .slice(0, 3)
        : [],
    };

    detailsCache.set(cacheKey, details);
    res.json({ ...details, cached: false });
  } catch (err) {
    handleApiError(res, err, 'تعذّر جلب التفاصيل الإضافية حالياً.');
  }
});

// Multimodal OCR endpoint: extracts exact text verbatim from uploaded/captured image
app.post('/api/ocr', async (req, res) => {
  try {
    if (!ai) {
      res.status(503).json({
        error: 'خدمة الذكاء الاصطناعي غير مهيأة حالياً.',
      });
      return;
    }

    const body = req.body as Partial<OcrRequest> | undefined;
    const rawBase64 = typeof body?.imageBase64 === 'string' ? body.imageBase64.trim() : '';
    const mimeType =
      typeof body?.mimeType === 'string' && /^image\/(jpeg|jpg|png|webp|gif)$/i.test(body.mimeType)
        ? body.mimeType.replace('image/jpg', 'image/jpeg')
        : 'image/jpeg';

    if (!rawBase64) {
      res.status(400).json({ error: 'لم يتم استلام أي صورة.' });
      return;
    }

    // Strip data URL prefix if client sent one
    const cleanData = rawBase64.includes(',') ? rawBase64.split(',')[1] : rawBase64;
    if (cleanData.length > 10 * 1024 * 1024) {
      res.status(413).json({ error: 'حجم الصورة كبير جداً. يرجى اختيار صورة أصغر.' });
      return;
    }

    const systemInstruction =
      'Extract ALL readable text from the image VERBATIM in its exact original language, preserving accents, punctuation, spelling, and paragraph breaks. Do NOT translate, do NOT summarize, do NOT add commentary.';

    const parsed = await callFastJson(
      systemInstruction,
      [
        {
          type: 'image',
          mime_type: mimeType,
          data: cleanData,
        },
        {
          type: 'text',
          text: 'Transcribe the text visible in this image accurately as JSON.',
        },
      ],
      OCR_SCHEMA
    );

    const extracted = sanitizeString(parsed.text, 50000);
    if (!extracted) {
      res.status(422).json({
        error: 'لم يُعثر على نص واضح في الصورة. جرّب التقاط صورة أوضح وبإضاءة أفضل.',
      });
      return;
    }

    res.json({
      text: extracted,
      detectedLang: sanitizeString(parsed.detectedLang, 12) || 'auto',
      detectedLangName: sanitizeString(parsed.detectedLangName, 40) || 'لغة أجنبية',
    });
  } catch (err) {
    handleApiError(res, err, 'تعذّر قراءة النص من الصورة. حاول مرة أخرى بصورة أوضح.');
  }
});

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Fahm Reader server running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
