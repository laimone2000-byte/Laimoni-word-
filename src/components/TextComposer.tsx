import React, { useMemo, useRef, useState } from 'react';
import {
  Camera,
  ClipboardPaste,
  FileUp,
  ImagePlus,
  Loader2,
  X,
} from 'lucide-react';
import type { ReadingDocument } from '../types';
import { countWords, detectDirection, detectLanguageHint } from '../utils/textParser';
import { compressImageForOCR } from '../utils/image';

interface TextComposerProps {
  onSubmit: (doc: ReadingDocument) => void;
  onCancel?: () => void;
  submitLabel?: string;
  compact?: boolean;
}

type InputTab = 'text' | 'image';

export const TextComposer: React.FC<TextComposerProps> = ({
  onSubmit,
  onCancel,
  submitLabel = 'بدء القراءة',
  compact = false,
}) => {
  const [tab, setTab] = useState<InputTab>('text');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [source, setSource] = useState<'paste' | 'file' | 'image'>('paste');
  const [detectedOverride, setDetectedOverride] = useState<{ code: string; label: string } | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  // Instant, zero-lag word count and language detection on bounded sample
  const stats = useMemo(() => {
    const trimmed = content.trim();
    if (!trimmed) return { words: 0, lang: null as { code: string; label: string } | null };
    const words = countWords(trimmed);
    const lang = detectedOverride ?? detectLanguageHint(trimmed);
    return { words, lang };
  }, [content, detectedOverride]);

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text.trim()) {
        setContent(text);
        setSource('paste');
        setDetectedOverride(null);
        setFeedback(null);
      } else {
        setFeedback('الحافظة فارغة حالياً.');
      }
    } catch {
      setFeedback('اضغط مطولاً أو Ctrl+V للصق النص داخل المربع.');
    }
  };

  const handleTextFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      if (text.trim()) {
        setContent(text);
        setSource('file');
        setDetectedOverride(null);
        if (!title.trim()) {
          setTitle(file.name.replace(/\.(txt|md)$/i, ''));
        }
        setFeedback(null);
      }
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  const processImageFile = async (file: File) => {
    setFeedback(null);
    setExtracting(true);
    setTab('image');

    try {
      const compressed = await compressImageForOCR(file);
      setImagePreview(compressed.previewUrl);

      const res = await fetch('/api/ocr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: compressed.base64,
          mimeType: compressed.mimeType,
        }),
      });

      const data = (await res.json()) as {
        text?: string;
        detectedLang?: string;
        detectedLangName?: string;
        error?: string;
      };

      if (!res.ok || !data.text) {
        throw new Error(data.error || 'تعذّر قراءة النص من الصورة.');
      }

      setContent(data.text);
      setSource('image');
      if (data.detectedLang && data.detectedLangName) {
        setDetectedOverride({ code: data.detectedLang, label: data.detectedLangName });
      }
      setTab('text');
      setFeedback('تم استخراج النص بنجاح — يمكنك البدء مباشرة أو تعديله.');
    } catch (err: unknown) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'تعذّر استخراج النص من الصورة. جرّب صورة أوضح.';
      setFeedback(msg);
    } finally {
      setExtracting(false);
    }
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) {
      void processImageFile(file);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    if (file.type.startsWith('image/')) {
      void processImageFile(file);
    } else if (/\.(txt|md)$/i.test(file.name) || file.type === 'text/plain') {
      const reader = new FileReader();
      reader.onload = () => {
        const text = typeof reader.result === 'string' ? reader.result : '';
        if (text.trim()) {
          setContent(text);
          setSource('file');
          setDetectedOverride(null);
          setTab('text');
          setFeedback(null);
        }
      };
      reader.readAsText(file, 'utf-8');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = content.trim();
    if (!cleaned) {
      setFeedback(tab === 'image' ? 'اختر صورة لاستخراج النص أولاً.' : 'الصق نصاً أو أضف صورة للبدء.');
      return;
    }

    const lang = detectedOverride ?? detectLanguageHint(cleaned);
    const firstLine = cleaned.split(/\n/)[0].trim();
    const autoTitle =
      title.trim() || firstLine.slice(0, 56) + (firstLine.length > 56 ? '…' : '');

    onSubmit({
      id: `doc-${Date.now()}`,
      title: autoTitle || 'نص جديد',
      content: cleaned,
      direction: detectDirection(cleaned),
      langHint: lang.code,
      langLabel: lang.label,
      wordCount: countWords(cleaned),
      updatedAt: Date.now(),
      source,
    });

    setTitle('');
    setContent('');
    setImagePreview(null);
    setDetectedOverride(null);
    setFeedback(null);
  };

  return (
    <form
      onSubmit={handleSubmit}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
      className="flex flex-col gap-4"
    >
      {/* Mode Switch: Paste Text vs Upload/Capture Image */}
      <div className="inline-flex items-center gap-1 rounded-xl p-1 surface-subtle border border-paper self-start">
        <button
          type="button"
          onClick={() => setTab('text')}
          className={`min-h-[38px] px-4 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
            tab === 'text'
              ? 'bg-[var(--paper-bg)] text-[var(--app-fg)] shadow-sm'
              : 'text-muted hover:text-[var(--app-fg)]'
          }`}
        >
          لصق نص مكتوب
        </button>
        <button
          type="button"
          onClick={() => setTab('image')}
          className={`inline-flex items-center gap-1.5 min-h-[38px] px-4 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
            tab === 'image'
              ? 'bg-[var(--paper-bg)] text-[var(--app-fg)] shadow-sm'
              : 'text-muted hover:text-[var(--app-fg)]'
          }`}
        >
          <ImagePlus className="w-3.5 h-3.5 text-accent" />
          <span>صورة للنص</span>
        </button>
      </div>

      {/* Hidden inputs for file / gallery / mobile camera */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".txt,.md,text/plain"
        onChange={handleTextFile}
        className="hidden"
      />
      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        onChange={handleImageChange}
        className="hidden"
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleImageChange}
        className="hidden"
      />

      {tab === 'image' ? (
        <div
          className={`rounded-2xl border-2 border-dashed p-6 sm:p-8 text-center transition-colors ${
            isDragging
              ? 'border-[var(--accent)] bg-accent-soft'
              : 'border-paper surface-subtle/50'
          }`}
        >
          {extracting ? (
            <div className="py-6 space-y-4">
              {imagePreview && (
                <img
                  src={imagePreview}
                  alt="معاينة الصورة"
                  className="mx-auto max-h-40 rounded-xl object-contain border border-paper opacity-80"
                />
              )}
              <div className="inline-flex items-center gap-2 text-sm font-medium text-accent">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>جاري استخراج النص الأصلي من الصورة بدقة…</span>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              {imagePreview ? (
                <div className="relative inline-block">
                  <img
                    src={imagePreview}
                    alt="الصورة المرفوعة"
                    className="mx-auto max-h-44 rounded-xl object-contain border border-paper"
                  />
                  <button
                    type="button"
                    onClick={() => setImagePreview(null)}
                    className="absolute -top-2 -left-2 inline-flex h-7 w-7 items-center justify-center rounded-full bg-[var(--paper-bg)] border border-paper text-muted hover:text-[var(--app-fg)] shadow-sm cursor-pointer"
                    aria-label="إزالة الصورة"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <ImagePlus className="w-10 h-10 mx-auto text-accent opacity-85" />
              )}

              <div className="space-y-1">
                <p className="text-sm font-semibold">أضف صورة لصفحة كتاب أو مقال أو لقطة شاشة</p>
                <p className="text-xs text-muted">
                  يُستخرج النص بلغته الأصلية كما هو ثم تضغط على أي كلمة أو جملة لترجمتها فوراً.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => imageInputRef.current?.click()}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-accent px-5 text-xs font-semibold text-white transition-colors cursor-pointer"
                >
                  <ImagePlus className="w-4 h-4" />
                  <span>اختيار صورة</span>
                </button>
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-paper bg-[var(--paper-bg)] px-5 text-xs font-semibold hover:bg-[var(--paper-subtle)] transition-colors cursor-pointer"
                >
                  <Camera className="w-4 h-4 text-accent" />
                  <span>تصوير بالكاميرا</span>
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {!compact && (
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              dir="auto"
              placeholder="عنوان اختياري (يُنشأ تلقائياً إذا تركته فارغاً)"
              className="w-full h-11 rounded-xl border border-paper bg-transparent px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--accent-ring)]"
            />
          )}

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handlePaste}
                  className="inline-flex min-h-[36px] items-center gap-1.5 px-3 rounded-lg bg-accent-soft text-accent text-xs font-semibold transition-colors cursor-pointer"
                >
                  <ClipboardPaste className="w-3.5 h-3.5" />
                  <span>لصق سريع</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex min-h-[36px] items-center gap-1.5 px-3 rounded-lg border border-paper text-xs font-medium text-muted hover:text-[var(--app-fg)] hover:bg-[var(--paper-subtle)] transition-colors cursor-pointer"
                >
                  <FileUp className="w-3.5 h-3.5" />
                  <span>ملف نصي</span>
                </button>
                {content && (
                  <button
                    type="button"
                    onClick={() => {
                      setContent('');
                      setTitle('');
                      setImagePreview(null);
                      setDetectedOverride(null);
                      setFeedback(null);
                    }}
                    className="inline-flex min-h-[36px] items-center px-2.5 rounded-lg text-xs font-medium text-muted hover:text-red-600 dark:hover:text-red-400 transition-colors cursor-pointer"
                  >
                    مسح
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2 text-xs text-muted tabular-nums">
                {stats.words > 0 && (
                  <>
                    <span>{stats.words} كلمة</span>
                    {stats.lang && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-[var(--app-fg)]">{stats.lang.label}</span>
                      </>
                    )}
                  </>
                )}
              </div>
            </div>

            <textarea
              value={content}
              onChange={(e) => {
                setContent(e.target.value);
                if (source !== 'image') setSource('paste');
                setDetectedOverride(null);
                if (feedback) setFeedback(null);
              }}
              dir="auto"
              rows={compact ? 8 : 9}
              placeholder="Paste your English, French, or any foreign text here..."
              className={`w-full rounded-2xl border p-4 text-base font-reading leading-relaxed focus:outline-none focus:ring-2 focus:ring-[var(--accent-ring)] resize-y bg-[var(--paper-bg)] ${
                isDragging ? 'border-[var(--accent)]' : 'border-paper'
              } ${compact ? 'min-h-[190px]' : 'min-h-[220px]'}`}
            />
          </div>
        </div>
      )}

      {feedback && (
        <p className="text-xs leading-relaxed text-accent font-medium">{feedback}</p>
      )}

      <div className="flex items-center justify-end gap-2.5 pt-1">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[44px] px-5 rounded-xl border border-paper text-sm font-medium hover:bg-[var(--paper-subtle)] transition-colors cursor-pointer"
          >
            إلغاء
          </button>
        )}
        <button
          type="submit"
          disabled={extracting || (tab === 'image' && !content.trim())}
          className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-accent px-6 text-sm font-semibold text-white transition-colors disabled:opacity-45 cursor-pointer disabled:cursor-default"
        >
          {submitLabel}
        </button>
      </div>
    </form>
  );
};
