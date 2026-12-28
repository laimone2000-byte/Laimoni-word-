import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AArrowDown,
  AArrowUp,
  Languages,
  Moon,
  ScrollText,
  Sun,
  Underline,
  Volume2,
  X,
} from 'lucide-react';
import type {
  FontScale,
  ParsedSentence,
  ReaderTheme,
  ReadingDocument,
  ReadingMode,
  SelectionPayload,
  TargetLang,
  TranslationResult,
} from '../types';
import {
  estimateReadMinutes,
  normalizeWordKey,
  parseDocumentText,
} from '../utils/textParser';
import { canSpeak, speakText } from '../utils/speech';
import { TranslationCard } from './TranslationCard';

interface InteractiveReaderProps {
  doc: ReadingDocument;
  readingMode: ReadingMode;
  onChangeMode: (mode: ReadingMode) => void;
  theme: ReaderTheme;
  onCycleTheme: () => void;
  fontScale: FontScale;
  onChangeFontScale: (scale: FontScale) => void;
  targetLang: TargetLang;
  onChangeTargetLang: (lang: TargetLang) => void;
  showCheckedHints: boolean;
  onToggleCheckedHints: () => void;
  selection: SelectionPayload | null;
  result: TranslationResult | null;
  loading: boolean;
  detailsLoading: boolean;
  detailsError: string | null;
  error: string | null;
  checkedKeys: Set<string>;
  isCurrentSaved: boolean;
  checkedCount: number;
  mobileSheetOpen: boolean;
  onCloseMobileSheet: () => void;
  onSelect: (payload: SelectionPayload) => void;
  onToggleSave: () => void;
  onTranslateSentence: () => void;
  onLoadDetails: () => void;
  onRetry: () => void;
}

const FONT_SIZE_CLASSES: Record<FontScale, string> = {
  sm: 'text-[17px] leading-[1.82]',
  md: 'text-[19px] sm:text-[20px] leading-[1.88]',
  lg: 'text-[22px] sm:text-[23px] leading-[1.9]',
  xl: 'text-[25px] sm:text-[26px] leading-[1.92]',
};

const FONT_ORDER: FontScale[] = ['sm', 'md', 'lg', 'xl'];

const THEME_LABELS: Record<ReaderTheme, string> = {
  light: 'فاتح',
  sepia: 'ورقي',
  dark: 'داكن',
};

const TARGET_LABELS: Record<TargetLang, string> = {
  ar: 'العربية',
  en: 'English',
  fr: 'Français',
};

const SOURCE_LABELS: Record<'paste' | 'file' | 'image', string> = {
  paste: 'نص ملصوق',
  file: 'ملف نصي',
  image: 'من صورة',
};

interface FloatingButtonState {
  text: string;
  contextSentence: string;
  top: number;
  left: number;
}

export const InteractiveReader: React.FC<InteractiveReaderProps> = ({
  doc,
  readingMode,
  onChangeMode,
  theme,
  onCycleTheme,
  fontScale,
  onChangeFontScale,
  targetLang,
  onChangeTargetLang,
  showCheckedHints,
  onToggleCheckedHints,
  selection,
  result,
  loading,
  detailsLoading,
  detailsError,
  error,
  checkedKeys,
  isCurrentSaved,
  checkedCount,
  mobileSheetOpen,
  onCloseMobileSheet,
  onSelect,
  onToggleSave,
  onTranslateSentence,
  onLoadDetails,
  onRetry,
}) => {
  const readerRef = useRef<HTMLDivElement | null>(null);
  const [floatingPhrase, setFloatingPhrase] = useState<FloatingButtonState | null>(null);

  const paragraphs = useMemo(() => parseDocumentText(doc.content), [doc.content]);
  const readMinutes = useMemo(() => estimateReadMinutes(doc.wordCount), [doc.wordCount]);

  useEffect(() => {
    setFloatingPhrase(null);
  }, [doc.id]);

  const updateFloatingSelection = useCallback(() => {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !readerRef.current) {
      setFloatingPhrase(null);
      return;
    }

    const text = sel.toString().trim();
    if (text.length < 2 || text.length > 600) {
      setFloatingPhrase(null);
      return;
    }

    const anchorNode = sel.anchorNode;
    if (!anchorNode || !readerRef.current.contains(anchorNode)) {
      setFloatingPhrase(null);
      return;
    }

    const wordCountInSel = text.split(/\s+/).filter(Boolean).length;
    if (wordCountInSel <= 1 && readingMode === 'word') {
      setFloatingPhrase(null);
      return;
    }

    const range = sel.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    const containerRect = readerRef.current.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) {
      setFloatingPhrase(null);
      return;
    }

    const el =
      anchorNode.nodeType === Node.ELEMENT_NODE
        ? (anchorNode as HTMLElement)
        : anchorNode.parentElement;
    const sentenceEl = el?.closest('[data-sentence-text]') as HTMLElement | null;
    const contextSentence = sentenceEl?.dataset.sentenceText || text;

    const top = Math.max(8, rect.top - containerRect.top - 48);
    const centerX = rect.left - containerRect.left + rect.width / 2;
    const clampedLeft = Math.min(Math.max(centerX, 72), containerRect.width - 72);

    setFloatingPhrase({
      text,
      contextSentence,
      top,
      left: clampedLeft,
    });
  }, [readingMode]);

  useEffect(() => {
    const handleMouseUp = () => {
      window.setTimeout(updateFloatingSelection, 20);
    };
    const handleSelectionChange = () => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed) {
        setFloatingPhrase(null);
      }
    };
    document.addEventListener('mouseup', handleMouseUp);
    document.addEventListener('touchend', handleMouseUp);
    document.addEventListener('selectionchange', handleSelectionChange);
    return () => {
      document.removeEventListener('mouseup', handleMouseUp);
      document.removeEventListener('touchend', handleMouseUp);
      document.removeEventListener('selectionchange', handleSelectionChange);
    };
  }, [updateFloatingSelection]);

  const handleWordClick = useCallback(
    (
      e: React.MouseEvent | React.KeyboardEvent,
      word: string,
      tokenId: string,
      sentence: ParsedSentence
    ) => {
      const browserSel = window.getSelection()?.toString().trim() ?? '';
      if (browserSel.length > 0 && browserSel.split(/\s+/).length > 1) {
        return;
      }

      e.stopPropagation();
      setFloatingPhrase(null);
      onSelect({
        id: tokenId,
        selectedText: word,
        contextSentence: sentence.rawText,
        selectionType: 'word',
        tokenKey: normalizeWordKey(word),
      });
    },
    [onSelect]
  );

  const handleSentenceClick = useCallback(
    (sentence: ParsedSentence) => {
      const browserSel = window.getSelection()?.toString().trim() ?? '';
      if (browserSel.length > 0 && browserSel.split(/\s+/).length > 1) {
        return;
      }

      setFloatingPhrase(null);
      onSelect({
        id: sentence.id,
        selectedText: sentence.rawText,
        contextSentence: sentence.rawText,
        selectionType: 'sentence',
      });
    },
    [onSelect]
  );

  const handleTranslateFloating = () => {
    if (!floatingPhrase) return;
    const isLongSentence = floatingPhrase.text.split(/\s+/).length >= 8;
    onSelect({
      id: `phrase-${Date.now()}`,
      selectedText: floatingPhrase.text,
      contextSentence: floatingPhrase.contextSentence,
      selectionType: isLongSentence ? 'sentence' : 'phrase',
      tokenKey: normalizeWordKey(floatingPhrase.text),
    });
    setFloatingPhrase(null);
    window.getSelection()?.removeAllRanges();
  };

  const currentFontIdx = FONT_ORDER.indexOf(fontScale);
  const decreaseFont = () => {
    if (currentFontIdx > 0) onChangeFontScale(FONT_ORDER[currentFontIdx - 1]);
  };
  const increaseFont = () => {
    if (currentFontIdx < FONT_ORDER.length - 1) onChangeFontScale(FONT_ORDER[currentFontIdx + 1]);
  };

  const ThemeIcon = theme === 'dark' ? Moon : theme === 'sepia' ? ScrollText : Sun;

  return (
    <div className="w-full">
      {/* Clean Workspace Toolbar */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5">
        <div
          className="inline-flex items-center gap-1 rounded-xl p-1 surface-subtle border border-paper"
          role="group"
          aria-label="وضع التحديد"
        >
          <button
            type="button"
            onClick={() => onChangeMode('word')}
            className={`min-h-[36px] px-3.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              readingMode === 'word'
                ? 'bg-[var(--paper-bg)] text-[var(--app-fg)] shadow-sm'
                : 'text-muted hover:text-[var(--app-fg)]'
            }`}
          >
            ترجمة كلمة
          </button>
          <button
            type="button"
            onClick={() => onChangeMode('sentence')}
            className={`min-h-[36px] px-3.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              readingMode === 'sentence'
                ? 'bg-[var(--paper-bg)] text-[var(--app-fg)] shadow-sm'
                : 'text-muted hover:text-[var(--app-fg)]'
            }`}
          >
            ترجمة جملة
          </button>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <div className="inline-flex items-center rounded-xl surface-subtle border border-paper p-0.5">
            <button
              type="button"
              onClick={decreaseFont}
              disabled={currentFontIdx === 0}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:text-[var(--app-fg)] hover:bg-[var(--paper-bg)] disabled:opacity-35 transition-colors cursor-pointer disabled:cursor-default"
              title="تصغير الخط"
              aria-label="تصغير الخط"
            >
              <AArrowDown className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={increaseFont}
              disabled={currentFontIdx === FONT_ORDER.length - 1}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:text-[var(--app-fg)] hover:bg-[var(--paper-bg)] disabled:opacity-35 transition-colors cursor-pointer disabled:cursor-default"
              title="تكبير الخط"
              aria-label="تكبير الخط"
            >
              <AArrowUp className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={onToggleCheckedHints}
            className={`inline-flex h-9 items-center gap-1.5 px-2.5 rounded-xl border border-paper text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              showCheckedHints
                ? 'bg-accent-soft text-accent border-transparent'
                : 'surface-subtle text-muted hover:text-[var(--app-fg)]'
            }`}
            title="إظهار خط خفيف تحت الكلمات التي ترجمتها"
          >
            <Underline className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">العلامات</span>
          </button>

          <button
            type="button"
            onClick={onCycleTheme}
            className="inline-flex h-9 items-center gap-1.5 px-2.5 rounded-xl surface-subtle border border-paper text-xs font-medium text-muted hover:text-[var(--app-fg)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="تبديل وضع القراءة"
          >
            <ThemeIcon className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{THEME_LABELS[theme]}</span>
          </button>

          <label className="relative inline-flex h-9 items-center rounded-xl surface-subtle border border-paper px-2.5 text-xs font-medium text-muted hover:text-[var(--app-fg)] transition-colors shrink-0">
            <Languages className="w-3.5 h-3.5 ml-1.5 shrink-0 text-accent" />
            <select
              value={targetLang}
              onChange={(e) => onChangeTargetLang(e.target.value as TargetLang)}
              aria-label="لغة الترجمة"
              className="bg-transparent text-xs font-medium text-[var(--app-fg)] focus:outline-none cursor-pointer pr-0.5"
            >
              {(Object.keys(TARGET_LABELS) as TargetLang[]).map((code) => (
                <option
                  key={code}
                  value={code}
                  className="bg-[var(--paper-bg)] text-[var(--app-fg)]"
                >
                  {TARGET_LABELS[code]}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {/* Main Dual-Column Desktop Layout / Single-Column Mobile Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <article className="lg:col-span-8 surface-paper rounded-2xl px-5 py-6 sm:px-9 sm:py-9 lg:px-12 lg:py-11 relative">
          <div className="mb-7 pb-5 border-b border-paper space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted tabular-nums">
              <span>{result?.detectedLangName || doc.langLabel}</span>
              <span aria-hidden="true">·</span>
              <span>{doc.wordCount} كلمة</span>
              <span aria-hidden="true">·</span>
              <span>{readMinutes === 1 ? 'دقيقة قراءة' : `${readMinutes} د قراءة`}</span>
              {doc.source && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{SOURCE_LABELS[doc.source]}</span>
                </>
              )}
            </div>

            <div className="flex items-start justify-between gap-3">
              <h1
                dir={doc.direction}
                className="font-reading text-2xl sm:text-[28px] font-semibold leading-snug text-balance"
              >
                {doc.title}
              </h1>
              {canSpeak() && (
                <button
                  type="button"
                  onClick={() =>
                    speakText(
                      doc.content.slice(0, 500),
                      result?.detectedLang || (doc.langHint !== 'auto' ? doc.langHint : 'en')
                    )
                  }
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg hover:bg-[var(--paper-subtle)] text-muted hover:text-[var(--app-fg)] transition-colors cursor-pointer"
                  title="استماع للفقرة الأولى"
                  aria-label="استماع للنص"
                >
                  <Volume2 className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* Interactive Original Text */}
          <div
            ref={readerRef}
            dir={doc.direction}
            className={`relative font-reading max-w-[68ch] space-y-6 select-text ${FONT_SIZE_CLASSES[fontScale]}`}
          >
            {floatingPhrase && (
              <button
                type="button"
                onClick={handleTranslateFloating}
                style={{
                  top: `${floatingPhrase.top}px`,
                  left: `${floatingPhrase.left}px`,
                  transform: 'translateX(-50%)',
                }}
                className="absolute z-20 inline-flex items-center gap-1.5 rounded-xl bg-accent px-3.5 py-2 text-xs font-semibold text-white shadow-lg whitespace-nowrap cursor-pointer animate-panel-in"
                dir="rtl"
              >
                <Languages className="w-3.5 h-3.5 shrink-0" />
                <span>ترجم المحدد</span>
              </button>
            )}

            {paragraphs.map((paragraph) => (
              <p key={paragraph.id} className="text-pretty">
                {paragraph.sentences.map((sentence) => {
                  const isSentenceActive =
                    selection?.selectionType === 'sentence' &&
                    selection.selectedText.trim() === sentence.rawText.trim();

                  if (readingMode === 'sentence') {
                    return (
                      <span
                        key={sentence.id}
                        role="button"
                        tabIndex={0}
                        data-sentence-text={sentence.rawText}
                        onClick={() => handleSentenceClick(sentence)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleSentenceClick(sentence);
                          }
                        }}
                        className={`reader-sentence ${
                          isSentenceActive ? 'reader-sentence-active' : ''
                        }`}
                      >
                        {sentence.rawText}{' '}
                      </span>
                    );
                  }

                  return (
                    <span
                      key={sentence.id}
                      data-sentence-text={sentence.rawText}
                      className={isSentenceActive ? 'reader-sentence-active rounded' : undefined}
                    >
                      {sentence.tokens.map((token) => {
                        if (!token.isWord) {
                          return <React.Fragment key={token.id}>{token.text}</React.Fragment>;
                        }
                        const key = normalizeWordKey(token.cleanWord);
                        const isWordActive =
                          selection?.selectionType === 'word' && selection.id === token.id;
                        const isChecked = showCheckedHints && checkedKeys.has(key);

                        return (
                          <span
                            key={token.id}
                            role="button"
                            tabIndex={0}
                            onClick={(e) =>
                              handleWordClick(e, token.cleanWord, token.id, sentence)
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                handleWordClick(e, token.cleanWord, token.id, sentence);
                              }
                            }}
                            className={`reader-word ${
                              isChecked ? 'reader-word-checked' : ''
                            } ${isWordActive ? 'reader-word-active' : ''}`}
                          >
                            {token.text}
                          </span>
                        );
                      })}
                    </span>
                  );
                })}
              </p>
            ))}
          </div>
        </article>

        {/* Desktop Sticky Translation Inspector */}
        <aside className="hidden lg:block lg:col-span-4 lg:sticky lg:top-20">
          <div className="surface-paper rounded-2xl p-6 min-h-[240px] flex flex-col justify-between">
            <TranslationCard
              selection={selection}
              result={result}
              loading={loading}
              detailsLoading={detailsLoading}
              detailsError={detailsError}
              error={error}
              isSaved={isCurrentSaved}
              targetLang={targetLang}
              checkedCount={checkedCount}
              onToggleSave={onToggleSave}
              onTranslateSentence={onTranslateSentence}
              onLoadDetails={onLoadDetails}
              onRetry={onRetry}
              sourceLangHint={doc.langHint}
            />
          </div>
        </aside>
      </div>

      {/* Mobile Slide-Up Bottom Sheet */}
      {mobileSheetOpen && selection && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex items-end bg-black/45 backdrop-blur-[1px]"
          onClick={onCloseMobileSheet}
        >
          <div
            className="surface-paper w-full rounded-t-3xl shadow-2xl px-5 pt-2.5 pb-6 pb-safe max-h-[82dvh] overflow-y-auto animate-sheet-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <span className="w-10" aria-hidden="true" />
              <div className="w-10 h-1.5 rounded-full bg-[var(--paper-border)]" />
              <button
                type="button"
                onClick={onCloseMobileSheet}
                className="inline-flex h-9 w-9 items-center justify-center rounded-full hover:bg-[var(--paper-subtle)] text-muted cursor-pointer"
                aria-label="إغلاق الترجمة"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <TranslationCard
              selection={selection}
              result={result}
              loading={loading}
              detailsLoading={detailsLoading}
              detailsError={detailsError}
              error={error}
              isSaved={isCurrentSaved}
              targetLang={targetLang}
              checkedCount={checkedCount}
              onToggleSave={onToggleSave}
              onTranslateSentence={onTranslateSentence}
              onLoadDetails={onLoadDetails}
              onRetry={onRetry}
              sourceLangHint={doc.langHint}
            />
          </div>
        </div>
      )}
    </div>
  );
};
