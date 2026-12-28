import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  Check,
  Copy,
  Download,
  Search,
  Trash2,
  Volume2,
} from 'lucide-react';
import type { SavedWord, SelectionType } from '../types';
import { canSpeak, speakText } from '../utils/speech';

interface VocabularyViewProps {
  items: SavedWord[];
  onDelete: (id: string) => void;
  onClearAll: () => void;
}

type VocabFilter = 'all' | SelectionType;

const FILTER_OPTIONS: { value: VocabFilter; label: string }[] = [
  { value: 'all', label: 'الكل' },
  { value: 'word', label: 'كلمات' },
  { value: 'phrase', label: 'عبارات' },
  { value: 'sentence', label: 'جمل' },
];

const TYPE_LABEL: Record<SelectionType, string> = {
  word: 'كلمة',
  phrase: 'عبارة',
  sentence: 'جملة',
};

export const VocabularyView: React.FC<VocabularyViewProps> = ({
  items,
  onDelete,
  onClearAll,
}) => {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<VocabFilter>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (filter !== 'all' && item.selectionType !== filter) return false;
      if (!q) return true;
      return (
        item.selectedText.toLowerCase().includes(q) ||
        item.translation.toLowerCase().includes(q) ||
        item.baseForm.toLowerCase().includes(q)
      );
    });
  }, [items, filter, search]);

  const handleCopy = async (item: SavedWord) => {
    try {
      await navigator.clipboard.writeText(`${item.selectedText} — ${item.translation}`);
      setCopiedId(item.id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleExportCSV = () => {
    if (items.length === 0) return;
    const escape = (s: string) => `"${(s || '').replace(/"/g, '""')}"`;
    const header = ['النص الأصلي', 'الترجمة', 'النوع', 'اللغة', 'الأصل', 'النطق', 'الجملة السياقية'].join(',');
    const rows = items.map((w) =>
      [
        escape(w.selectedText),
        escape(w.translation),
        escape(TYPE_LABEL[w.selectionType]),
        escape(w.detectedLangName),
        escape(w.baseForm),
        escape(w.pronunciation),
        escape(w.contextSentence),
      ].join(',')
    );
    const csv = '\uFEFF' + [header, ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tapword-vocabulary-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">دفتر المفردات المحفوظة</h1>
          <p className="text-sm text-muted mt-1 tabular-nums">
            {items.length === 0
              ? 'احفظ أي كلمة أو جملة أثناء القراءة لمراجعتها هنا لاحقاً.'
              : `${items.length} ${items.length === 1 ? 'عنصر محفوظ' : 'عناصر محفوظة'}`}
          </p>
        </div>

        {items.length > 0 && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportCSV}
              className="inline-flex min-h-[40px] items-center gap-1.5 px-3.5 rounded-xl border border-paper text-xs font-medium hover:bg-[var(--paper-subtle)] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-accent" />
              <span>تصدير CSV</span>
            </button>
            {confirmClear ? (
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onClearAll();
                    setConfirmClear(false);
                  }}
                  className="min-h-[40px] px-3 rounded-xl bg-red-600 text-white text-xs font-medium cursor-pointer"
                >
                  تأكيد المسح
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="min-h-[40px] px-3 rounded-xl border border-paper text-xs font-medium cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex min-h-[40px] items-center gap-1.5 px-3 rounded-xl text-xs font-medium text-muted hover:text-red-600 dark:hover:text-red-400 hover:bg-red-500/8 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>مسح الكل</span>
              </button>
            )}
          </div>
        )}
      </div>

      {items.length > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-muted absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ابحث في الكلمات أو الترجمة…"
              className="w-full h-11 rounded-xl surface-paper pr-10 pl-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--accent-ring)]"
            />
          </div>

          <div className="inline-flex items-center gap-1 rounded-xl p-1 surface-subtle border border-paper self-start">
            {FILTER_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setFilter(opt.value)}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  filter === opt.value
                    ? 'bg-[var(--paper-bg)] text-[var(--app-fg)] shadow-sm'
                    : 'text-muted hover:text-[var(--app-fg)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {items.length === 0 ? (
        <div className="surface-paper rounded-2xl py-16 px-6 text-center space-y-3">
          <Bookmark className="w-9 h-9 mx-auto text-muted opacity-50" />
          <h2 className="text-base font-semibold">دفترك فارغ حالياً</h2>
          <p className="text-sm text-muted max-w-sm mx-auto leading-relaxed">
            عند قراءة أي نص، اضغط على الكلمة أو الجملة التي تريد تذكرها ثم اختر «حفظ الكلمة».
          </p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="surface-paper rounded-2xl py-12 px-6 text-center">
          <p className="text-sm text-muted">لا توجد نتائج مطابقة لبحثك.</p>
        </div>
      ) : (
        <div className="surface-paper rounded-2xl divide-y divide-[var(--paper-border)] overflow-hidden">
          {filtered.map((item) => (
            <div
              key={item.id}
              className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4 hover:bg-[var(--paper-subtle)]/40 transition-colors"
            >
              <div className="space-y-1.5 min-w-0 flex-1">
                <div className="flex items-center gap-2 text-xs text-muted">
                  <span>{TYPE_LABEL[item.selectionType]}</span>
                  {item.detectedLangName && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{item.detectedLangName}</span>
                    </>
                  )}
                  {item.partOfSpeech && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{item.partOfSpeech}</span>
                    </>
                  )}
                </div>

                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <span
                    dir="auto"
                    className={`font-reading font-semibold ${
                      item.selectionType === 'sentence' ? 'text-base' : 'text-lg'
                    }`}
                  >
                    {item.selectedText}
                  </span>
                  {item.pronunciation && (
                    <span dir="ltr" className="text-xs font-mono-code text-muted">
                      {item.pronunciation}
                    </span>
                  )}
                </div>

                <p className="text-sm font-medium text-accent leading-relaxed">
                  {item.translation}
                </p>

                {item.selectionType !== 'sentence' && item.contextSentence && (
                  <p dir="auto" className="text-xs font-reading text-muted leading-relaxed pt-0.5 line-clamp-2">
                    {item.contextSentence}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-1 shrink-0 self-end sm:self-start">
                {canSpeak() && (
                  <button
                    type="button"
                    onClick={() => speakText(item.selectedText, item.detectedLang)}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-lg hover:bg-[var(--paper-subtle)] text-muted hover:text-[var(--app-fg)] transition-colors cursor-pointer"
                    aria-label="نطق"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleCopy(item)}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-lg hover:bg-[var(--paper-subtle)] text-muted hover:text-[var(--app-fg)] transition-colors cursor-pointer"
                  aria-label="نسخ"
                >
                  {copiedId === item.id ? (
                    <Check className="w-4 h-4 text-accent" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(item.id)}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-lg hover:bg-red-500/10 text-muted hover:text-red-600 dark:hover:text-red-400 transition-colors cursor-pointer"
                  aria-label="حذف"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
