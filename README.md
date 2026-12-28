# TapWord — Smart Tap-to-Translate Reader

**Live App URL:** https://amine-2008.ai.studio

A fast, responsive web & installable PWA reader for **mobile and desktop** that keeps texts in their original language (English, French, and more) and translates **only the word, phrase, or sentence you tap** with high contextual accuracy. *(بالعربية: اقرأ النصوص بلغتها الأصلية واضغط على أي كلمة أو جملة فقط لترجمتها فوراً بدقة عالية).*

## Features

- **Original-Language Reading**: Paste text, upload `.txt`/`.md` files, or upload/capture an image (camera OCR) to extract text verbatim while keeping it untouched in its original language.
- **Ultra-Fast Two-Stage Translation**: Tap any word or sentence for an instant concise contextual translation, with an optional **"تفاصيل أكثر"** button for pronunciation (IPA), lemma, part of speech, synonyms, and contextual notes.
- **Custom Phrase Selection**: Highlight any idiom or multi-word phrase to translate just that selection.
- **Vocabulary Notebook**: Save, search, filter, pronounce, and export saved words/sentences as CSV.
- **Installable PWA**: Works on Android, iOS Safari, and Desktop Chrome/Edge with home-screen shortcuts (`إضافة نص أو صورة`, `المفردات المحفوظة`) and offline access for saved texts and cached translations.
- **Reading Comfort**: Light, Sepia, and Dark themes, adjustable font sizes, and target language switching (`العربية`, `English`, `Français`).

## Local Setup

```bash
npm install
```

Create a `.env` file based on `.env.example` and add your Gemini API key:

```env
GEMINI_API_KEY="YOUR_GEMINI_API_KEY"
```

Run in development:

```bash
npm run dev
```

Build for production:

```bash
npm run build
```
