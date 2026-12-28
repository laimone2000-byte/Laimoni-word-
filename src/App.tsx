import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bookmark, BookOpen, FolderOpen, Plus } from 'lucide-react';
import type {
  AppTab,
  FontScale,
  ReaderTheme,
  ReadingDocument,
  ReadingMode,
  SavedWord,
  SelectionPayload,
  TargetLang,
  TranslationResult,
  WordDetails,
} from './types';
import { useLocalStorage } from './hooks/useLocalStorage';
import { normalizeWordKey } from './utils/textParser';
import { InteractiveReader } from './components/InteractiveReader';
import { TextComposer } from './components/TextComposer';
import { VocabularyView } from './components/VocabularyView';
import { LibraryView } from './components/LibraryView';
import { TextInputModal } from './components/TextInputModal';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';

const THEME_CYCLE: ReaderTheme[] = ['light', 'sepia', 'dark'];

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('reader');
  // Clean initial state (v2): NO pre-loaded sample texts
  const [documents, setDocuments] = useLocalStorage<ReadingDocument[]>('fahm.docs.v2', []);
  const [activeDocId, setActiveDocId] = useLocalStorage<string>('fahm.activeDoc.v2', '');
  const [savedWords, setSavedWords] = useLocalStorage<SavedWord[]>('fahm.vocab.v1', []);
  const [theme, setTheme] = useLocalStorage<ReaderTheme>('fahm.theme.v1', 'light');
  const [fontScale, setFontScale] = useLocalStorage<FontScale>('fahm.fontScale.v1', 'md');
  const [readingMode, setReadingMode] = useLocalStorage<ReadingMode>('fahm.mode.v1', 'word');
  const [targetLang, setTargetLang] = useLocalStorage<TargetLang>('fahm.targetLang.v1', 'ar');
  const [showCheckedHints, setShowCheckedHints] = useLocalStorage<boolean>('fahm.checkedHints.v1', true);
  const [clientCache, setClientCache] = useLocalStorage<Record<string, TranslationResult>>('fahm.cache.v2', {});

  const [inputOpen, setInputOpen] = useState(false);
  const [selection, setSelection] = useState<SelectionPayload | null>(null);
  const [result, setResult] = useState<TranslationResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [detailsError, setDetailsError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [checkedWordKeys, setCheckedWordKeys] = useState<string[]>([]);
  const [checkedCount, setCheckedCount] = useState(0);

  const abortRef = useRef<AbortController | null>(null);
  const detailsAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const action = params.get('action');
    const tab = params.get('tab');

    if (tab === 'vocab' || tab === 'library' || tab === 'reader') {
      setActiveTab(tab);
    }
    if (action === 'new') {
      setActiveTab('reader');
      if (documents.length > 0) {
        setInputOpen(true);
      }
    }

    if (action || tab) {
      params.delete('action');
      params.delete('tab');
      const query = params.toString();
      const nextUrl = `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`;
      window.history.replaceState({}, '', nextUrl);
    }
    // Run only once on initial app launch to handle PWA shortcuts
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('dark', 'sepia');
    if (theme === 'dark') root.classList.add('dark');
    if (theme === 'sepia') root.classList.add('sepia');

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute(
        'content',
        theme === 'dark' ? '#0D1217' : theme === 'sepia' ? '#EFE9DC' : '#0F4C5C'
      );
    }
  }, [theme]);

  const activeDoc = useMemo(() => {
    if (documents.length === 0) return null;
    return documents.find((d) => d.id === activeDocId) ?? documents[0];
  }, [documents, activeDocId]);

  const checkedKeySet = useMemo(() => {
    const set = new Set<string>(checkedWordKeys);
    for (const w of savedWords) {
      set.add(normalizeWordKey(w.selectedText));
    }
    return set;
  }, [checkedWordKeys, savedWords]);

  const buildCacheKey = (payload: SelectionPayload, lang: TargetLang) =>
    `${lang}::${payload.selectionType}::${payload.selectedText.trim().toLowerCase()}::${payload.contextSentence.trim().slice(0, 180).toLowerCase()}`;

  // Stage 1: Ultra-fast concise contextual translation
  const runTranslation = useCallback(
    async (payload: SelectionPayload, overrideTargetLang?: TargetLang) => {
      const lang = overrideTargetLang ?? targetLang;
      const cacheKey = buildCacheKey(payload, lang);

      setSelection(payload);
      setError(null);
      setDetailsError(null);
      setDetailsLoading(false);
      setMobileSheetOpen(true);

      if (detailsAbortRef.current) {
        detailsAbortRef.current.abort();
      }

      const cached = clientCache[cacheKey];
      if (cached) {
        setResult(cached);
        setLoading(false);
        if (payload.tokenKey) {
          setCheckedWordKeys((prev) =>
            prev.includes(payload.tokenKey!) ? prev : [...prev, payload.tokenKey!]
          );
        }
        return;
      }

      if (abortRef.current) {
        abortRef.current.abort();
      }
      const controller = new AbortController();
      abortRef.current = controller;

      setLoading(true);
      setResult(null);

      try {
        const res = await fetch('/api/translate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            selectedText: payload.selectedText,
            contextSentence: payload.contextSentence,
            selectionType: payload.selectionType,
            targetLang: lang,
            sourceLangHint: activeDoc?.langHint,
          }),
        });

        const data = (await res.json()) as TranslationResult & { error?: string };
        if (!res.ok) {
          throw new Error(data.error || 'تعذّر إتمام الترجمة الآن.');
        }

        if (controller.signal.aborted) return;

        setResult(data);
        setLoading(false);
        setCheckedCount((c) => c + 1);

        if (payload.tokenKey) {
          setCheckedWordKeys((prev) =>
            prev.includes(payload.tokenKey!) ? prev : [...prev, payload.tokenKey!]
          );
        }

        setClientCache((prev) => {
          const keys = Object.keys(prev);
          const next = { ...prev, [cacheKey]: data };
          if (keys.length >= 400) {
            delete next[keys[0]];
          }
          return next;
        });

        if (data.detectedLang && activeDoc && activeDoc.langHint === 'auto') {
          setDocuments((prev) =>
            prev.map((d) =>
              d.id === activeDoc.id
                ? { ...d, langHint: data.detectedLang, langLabel: data.detectedLangName }
                : d
            )
          );
        }
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        const msg =
          err instanceof Error && err.message
            ? err.message
            : 'تعذّر الاتصال بخدمة الترجمة. تحقق من الإنترنت وحاول مجدداً.';
        setError(msg);
        setLoading(false);
      }
    },
    [targetLang, clientCache, activeDoc, setClientCache, setDocuments]
  );

  // Stage 2: Optional on-demand linguistic details
  const handleLoadDetails = useCallback(async () => {
    if (!selection || !result || result.details) return;
    const cacheKey = buildCacheKey(selection, targetLang);

    if (detailsAbortRef.current) {
      detailsAbortRef.current.abort();
    }
    const controller = new AbortController();
    detailsAbortRef.current = controller;

    setDetailsLoading(true);
    setDetailsError(null);

    try {
      const res = await fetch('/api/details', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          selectedText: selection.selectedText,
          contextSentence: selection.contextSentence,
          selectionType: selection.selectionType,
          targetLang,
        }),
      });

      const details = (await res.json()) as WordDetails & { error?: string };
      if (!res.ok) {
        throw new Error(details.error || 'تعذّر جلب التفاصيل الآن.');
      }

      if (controller.signal.aborted) return;

      const updated: TranslationResult = {
        ...result,
        details: {
          literal: details.literal || '',
          partOfSpeech: details.partOfSpeech || '',
          baseForm: details.baseForm || '',
          pronunciation: details.pronunciation || '',
          note: details.note || '',
          synonyms: Array.isArray(details.synonyms) ? details.synonyms : [],
        },
      };

      setResult(updated);
      setClientCache((prev) => ({ ...prev, [cacheKey]: updated }));
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      const msg = err instanceof Error ? err.message : 'تعذّر جلب التفاصيل الإضافية.';
      setDetailsError(msg);
    } finally {
      if (!controller.signal.aborted) {
        setDetailsLoading(false);
      }
    }
  }, [selection, result, targetLang, setClientCache]);

  const handleChangeTargetLang = (nextLang: TargetLang) => {
    setTargetLang(nextLang);
    if (selection) {
      void runTranslation(selection, nextLang);
    }
  };

  const handleTranslateSentence = () => {
    if (!selection || !selection.contextSentence) return;
    void runTranslation({
      id: `sent-${Date.now()}`,
      selectedText: selection.contextSentence,
      contextSentence: selection.contextSentence,
      selectionType: 'sentence',
    });
  };

  const handleCycleTheme = () => {
    const idx = THEME_CYCLE.indexOf(theme);
    setTheme(THEME_CYCLE[(idx + 1) % THEME_CYCLE.length]);
  };

  const isCurrentSaved = useMemo(() => {
    if (!selection) return false;
    const norm = selection.selectedText.trim().toLowerCase();
    return savedWords.some(
      (w) => w.selectedText.trim().toLowerCase() === norm && w.targetLang === targetLang
    );
  }, [selection, savedWords, targetLang]);

  const handleToggleSave = () => {
    if (!selection || !result) return;
    const norm = selection.selectedText.trim().toLowerCase();
    const existing = savedWords.find(
      (w) => w.selectedText.trim().toLowerCase() === norm && w.targetLang === targetLang
    );

    if (existing) {
      setSavedWords((prev) => prev.filter((w) => w.id !== existing.id));
    } else {
      const entry: SavedWord = {
        id: `word-${Date.now()}`,
        selectedText: selection.selectedText.trim(),
        translation: result.translation,
        contextSentence: selection.contextSentence,
        selectionType: selection.selectionType,
        partOfSpeech: result.details?.partOfSpeech || '',
        baseForm: result.details?.baseForm || '',
        pronunciation: result.details?.pronunciation || '',
        detectedLang: result.detectedLang,
        detectedLangName: result.detectedLangName,
        targetLang,
        note: result.details?.note || '',
        savedAt: Date.now(),
      };
      setSavedWords((prev) => [entry, ...prev]);
    }
  };

  const handleAddDocument = (doc: ReadingDocument) => {
    setDocuments((prev) => [doc, ...prev]);
    setActiveDocId(doc.id);
    setSelection(null);
    setResult(null);
    setError(null);
    setDetailsError(null);
    setMobileSheetOpen(false);
    setActiveTab('reader');
  };

  const handleOpenDocument = (doc: ReadingDocument) => {
    setActiveDocId(doc.id);
    setSelection(null);
    setResult(null);
    setError(null);
    setDetailsError(null);
    setMobileSheetOpen(false);
    setActiveTab('reader');
  };

  const handleDeleteDocument = (id: string) => {
    setDocuments((prev) => {
      const next = prev.filter((d) => d.id !== id);
      if (activeDocId === id) {
        setActiveDocId(next[0]?.id ?? '');
        setSelection(null);
        setResult(null);
      }
      return next;
    });
  };

  const navItems: { id: AppTab; label: string; icon: typeof BookOpen }[] = [
    { id: 'reader', label: 'القراءة', icon: BookOpen },
    { id: 'vocab', label: 'المفردات', icon: Bookmark },
    { id: 'library', label: 'النصوص', icon: FolderOpen },
  ];

  return (
    <div className="min-h-dvh flex flex-col">
      {/* Top Bar — 3 Clean Zones */}
      <header className="sticky top-0 z-30 h-14 bg-[var(--app-bg)]/90 backdrop-blur-md border-b border-paper">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setActiveTab('reader')}
            className="text-xl font-bold tracking-tight text-accent whitespace-nowrap shrink-0 cursor-pointer"
          >
            TapWord
          </button>

          <nav className="hidden lg:flex items-center gap-7" aria-label="التنقل الرئيسي">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active ? 'text-[var(--app-fg)]' : 'text-muted hover:text-[var(--app-fg)]'
                  }`}
                >
                  <span>{item.label}</span>
                  {item.id === 'vocab' && savedWords.length > 0 && (
                    <span className="mr-1.5 text-xs text-muted tabular-nums">
                      {savedWords.length}
                    </span>
                  )}
                  {active && (
                    <span className="absolute inset-x-0 -bottom-[17px] h-[2px] bg-accent rounded-full" />
                  )}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton />
            {activeDoc && (
              <button
                type="button"
                onClick={() => setInputOpen(true)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-accent px-3.5 sm:px-4 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>نص جديد</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 pt-6 pb-24 lg:py-8">
        {activeTab === 'reader' && !activeDoc && (
          <div className="max-w-2xl mx-auto pt-2 sm:pt-8 space-y-6">
            <div className="space-y-2 text-center sm:text-right">
              <h1 className="text-2xl sm:text-3xl font-bold leading-snug text-balance">
                أضف نصاً مكتوباً أو صورة للبدء
              </h1>
              <p className="text-sm sm:text-base text-muted leading-relaxed">
                يبقى النص بلغته الأصلية كما هو، واضغط على أي كلمة أو جملة فقط لترجمتها فوراً بدقة عالية حسب السياق.
              </p>
            </div>

            <div className="surface-paper rounded-2xl p-5 sm:p-7">
              <TextComposer onSubmit={handleAddDocument} submitLabel="بدء القراءة" />
            </div>
          </div>
        )}

        {activeTab === 'reader' && activeDoc && (
          <InteractiveReader
            doc={activeDoc}
            readingMode={readingMode}
            onChangeMode={setReadingMode}
            theme={theme}
            onCycleTheme={handleCycleTheme}
            fontScale={fontScale}
            onChangeFontScale={setFontScale}
            targetLang={targetLang}
            onChangeTargetLang={handleChangeTargetLang}
            showCheckedHints={showCheckedHints}
            onToggleCheckedHints={() => setShowCheckedHints((v) => !v)}
            selection={selection}
            result={result}
            loading={loading}
            detailsLoading={detailsLoading}
            detailsError={detailsError}
            error={error}
            checkedKeys={checkedKeySet}
            isCurrentSaved={isCurrentSaved}
            checkedCount={checkedCount}
            mobileSheetOpen={mobileSheetOpen}
            onCloseMobileSheet={() => setMobileSheetOpen(false)}
            onSelect={(payload) => void runTranslation(payload)}
            onToggleSave={handleToggleSave}
            onTranslateSentence={handleTranslateSentence}
            onLoadDetails={() => void handleLoadDetails()}
            onRetry={() => {
              if (selection) void runTranslation(selection);
            }}
          />
        )}

        {activeTab === 'vocab' && (
          <VocabularyView
            items={savedWords}
            onDelete={(id) => setSavedWords((prev) => prev.filter((w) => w.id !== id))}
            onClearAll={() => setSavedWords([])}
          />
        )}

        {activeTab === 'library' && (
          <LibraryView
            documents={documents}
            activeDocId={activeDoc?.id ?? ''}
            onOpenDoc={handleOpenDocument}
            onDeleteDoc={handleDeleteDocument}
            onNewText={() => setInputOpen(true)}
          />
        )}
      </main>

      {/* Mobile Fixed Bottom Navigation Bar */}
      <nav
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-[var(--paper-bg)]/95 backdrop-blur-md border-t border-paper pb-safe"
        aria-label="التنقل السفلي"
      >
        <div className="grid grid-cols-3 h-14 items-center">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex flex-col items-center justify-center min-h-[44px] gap-0.5 transition-colors cursor-pointer ${
                  active ? 'text-accent' : 'text-muted'
                }`}
              >
                <Icon className="w-5 h-5" strokeWidth={active ? 2.2 : 1.8} />
                <span className="text-[11px] font-medium leading-none">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <TextInputModal
        open={inputOpen}
        onClose={() => setInputOpen(false)}
        onSubmit={handleAddDocument}
      />

      <OfflineIndicator />
    </div>
  );
}
