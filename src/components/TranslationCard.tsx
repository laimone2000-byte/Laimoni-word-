import React, { useState } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  Check,
  ChevronDown,
  Copy,
  Loader2,
  Maximize2,
  RotateCcw,
  Volume2,
} from 'lucide-react';
import type { SelectionPayload, TargetLang, TranslationResult } from '../types';
import { canSpeak, speakText } from '../utils/speech';

interface TranslationCardProps {
  selection: SelectionPayload | null;
  result: TranslationResult | null;
  loading: boolean;
  detailsLoading: boolean;
  detailsError: string | null;
  error: string | null;
  isSaved: boolean;
  targetLang: TargetLang;
  checkedCount: number;
  onToggleSave: () => void;
  onTranslateSentence: () => void;
  onLoadDetails: () => void;
  onRetry: () => void;
  sourceLangHint?: string;
}

const SELECTION_TYPE_LABELS: Record<SelectionPayload['selectionType'], string> = {
  word: 'كلمة',
  phrase: 'عبارة',
  sentence: 'جملة',
};

const TARGET_LANG_NAMES: Record<TargetLang, string> = {
  ar: 'العربية',
  en: 'الإنجليزية',
  fr: 'الفرنسية',
};

export const TranslationCard: React.FC<TranslationCardProps> = ({
  selection,
  result,
  loading,
  detailsLoading,
  detailsError,
  error,
  isSaved,
  targetLang,
  checkedCount,
  onToggleSave,
  onTranslateSentence,
  onLoadDetails,
  onRetry,
  sourceLangHint,
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.translation);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard errors
    }
  };

  const handleSpeak = () => {
    if (!selection) return;
    const lang = result?.detectedLang || (sourceLangHint !== 'auto' ? sourceLangHint : 'en');
    speakText(selection.selectedText, lang);
  };

  if (!selection) {
    return (
      <div className="flex flex-col justify-between h-full py-2">
        <div className="space-y-3">
          <p className="text-xs font-medium text-muted">الترجمة الفورية</p>
          <h2 className="text-lg font-semibold leading-snug text-balance">
            اضغط على أي كلمة أو جملة فقط
          </h2>
          <p className="text-sm leading-relaxed text-muted">
            تظهر الترجمة السياقية المختصرة هنا بسرعة فائقة، ويمكنك طلب تفاصيل إضافية اختيارياً عند الحاجة.
          </p>
        </div>

        <div className="mt-8 pt-5 border-t border-paper space-y-2 text-xs text-muted">
          <div className="flex items-center justify-between gap-4">
            <span>لغة الترجمة</span>
            <span className="font-medium text-[var(--app-fg)]">{TARGET_LANG_NAMES[targetLang]}</span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span>ترجمات هذه الجلسة</span>
            <span className="font-medium text-[var(--app-fg)] tabular-nums">{checkedCount}</span>
          </div>
        </div>
      </div>
    );
  }

  const isTargetRTL = targetLang === 'ar';
  const showExpandSentence =
    selection.selectionType !== 'sentence' &&
    selection.contextSentence &&
    selection.contextSentence.trim().toLowerCase() !== selection.selectedText.trim().toLowerCase();
  const details = result?.details;

  return (
    <div className="flex flex-col gap-4 animate-panel-in">
      {/* Original Selected Expression */}
      <div className="space-y-2 pb-3.5 border-b border-paper">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 text-xs text-muted min-w-0">
            <span className="whitespace-nowrap">{SELECTION_TYPE_LABELS[selection.selectionType]}</span>
            {result?.detectedLangName && (
              <>
                <span aria-hidden="true">·</span>
                <span className="truncate">{result.detectedLangName}</span>
              </>
            )}
            {details?.partOfSpeech && (
              <>
                <span aria-hidden="true">·</span>
                <span className="truncate">{details.partOfSpeech}</span>
              </>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {canSpeak() && (
              <button
                type="button"
                onClick={handleSpeak}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg hover:bg-[var(--paper-subtle)] text-muted hover:text-[var(--app-fg)] transition-colors cursor-pointer"
                title="نطق"
                aria-label="نطق"
              >
                <Volume2 className="w-4 h-4" />
              </button>
            )}
            {result && (
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg hover:bg-[var(--paper-subtle)] text-muted hover:text-[var(--app-fg)] transition-colors cursor-pointer"
                title="نسخ الترجمة"
                aria-label="نسخ الترجمة"
              >
                {copied ? <Check className="w-4 h-4 text-accent" /> : <Copy className="w-4 h-4" />}
              </button>
            )}
          </div>
        </div>

        <p
          dir="auto"
          className={`font-reading font-medium leading-snug break-words ${
            selection.selectionType === 'sentence' ? 'text-[17px]' : 'text-2xl'
          }`}
        >
          {selection.selectedText}
        </p>

        {details && (details.pronunciation || details.baseForm) && (
          <div
            dir="ltr"
            className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted justify-end"
          >
            {details.pronunciation && (
              <span className="font-mono-code">{details.pronunciation}</span>
            )}
            {details.baseForm &&
              details.baseForm.toLowerCase() !== selection.selectedText.toLowerCase() && (
                <span>
                  Lemma: <strong className="font-medium text-[var(--app-fg)]">{details.baseForm}</strong>
                </span>
              )}
          </div>
        )}
      </div>

      {/* Stage 1: Instant Concise Translation */}
      {loading && (
        <div className="space-y-2.5 py-1" aria-busy="true" aria-label="جاري الترجمة">
          <div className="h-7 w-1/2 rounded-md bg-[var(--paper-subtle)] animate-pulse" />
        </div>
      )}

      {!loading && error && (
        <div className="space-y-3 rounded-xl bg-red-500/8 border border-red-500/20 p-4">
          <p className="text-sm text-red-700 dark:text-red-300 leading-relaxed">{error}</p>
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-lg border border-red-500/30 text-xs font-medium text-red-700 dark:text-red-300 hover:bg-red-500/10 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>إعادة المحاولة</span>
          </button>
        </div>
      )}

      {!loading && !error && result && (
        <div className="space-y-4">
          <p
            dir={isTargetRTL ? 'rtl' : 'ltr'}
            className={`font-semibold leading-relaxed ${
              selection.selectionType === 'sentence' ? 'text-[17px]' : 'text-2xl text-accent'
            }`}
          >
            {result.translation}
          </p>

          {/* Stage 2: Optional On-Demand Linguistic Details */}
          {details ? (
            <div className="space-y-2.5 pt-1 border-t border-paper animate-panel-in">
              {details.literal && details.literal.trim() !== result.translation.trim() && (
                <div className="flex items-baseline gap-2 text-xs text-muted pt-2">
                  <span className="shrink-0">معنى آخر:</span>
                  <span className="text-[var(--app-fg)] font-medium">{details.literal}</span>
                </div>
              )}

              {details.synonyms.length > 0 && selection.selectionType !== 'sentence' && (
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                  <span>مرادفات:</span>
                  <span className="text-[var(--app-fg)]">{details.synonyms.join(' · ')}</span>
                </div>
              )}

              {details.note && (
                <p className="text-xs leading-relaxed text-muted bg-[var(--paper-subtle)] rounded-xl px-3.5 py-2.5">
                  {details.note}
                </p>
              )}

              {!details.literal && details.synonyms.length === 0 && !details.note && !details.pronunciation && !details.baseForm && (
                <p className="text-xs text-muted pt-1">لا توجد ملاحظات إضافية لهذا التعبير.</p>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onLoadDetails}
                disabled={detailsLoading}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg text-xs font-medium text-muted hover:text-accent transition-colors cursor-pointer disabled:opacity-60"
              >
                {detailsLoading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-accent" />
                    <span>جاري جلب التفاصيل…</span>
                  </>
                ) : (
                  <>
                    <ChevronDown className="w-3.5 h-3.5" />
                    <span>تفاصيل أكثر (النطق، الأصل، المرادفات)</span>
                  </>
                )}
              </button>
            </div>
          )}

          {detailsError && (
            <p className="text-xs text-red-600 dark:text-red-400">{detailsError}</p>
          )}

          {/* Action Row */}
          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={onToggleSave}
              className={`inline-flex flex-1 items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                isSaved ? 'bg-accent-soft text-accent' : 'bg-accent text-white'
              }`}
            >
              {isSaved ? (
                <>
                  <BookmarkCheck className="w-4 h-4 shrink-0" />
                  <span>محفوظة</span>
                </>
              ) : (
                <>
                  <Bookmark className="w-4 h-4 shrink-0" />
                  <span>حفظ الكلمة</span>
                </>
              )}
            </button>

            {showExpandSentence && (
              <button
                type="button"
                onClick={onTranslateSentence}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 rounded-xl border border-paper text-xs font-medium hover:bg-[var(--paper-subtle)] transition-colors whitespace-nowrap cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5 shrink-0 text-accent" />
                <span>ترجم الجملة</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
