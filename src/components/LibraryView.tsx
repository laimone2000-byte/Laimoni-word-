import React from 'react';
import { ArrowLeft, FolderOpen, Plus, Trash2 } from 'lucide-react';
import type { ReadingDocument } from '../types';
import { estimateReadMinutes } from '../utils/textParser';

interface LibraryViewProps {
  documents: ReadingDocument[];
  activeDocId: string;
  onOpenDoc: (doc: ReadingDocument) => void;
  onDeleteDoc: (id: string) => void;
  onNewText: () => void;
}

const SOURCE_LABELS: Record<'paste' | 'file' | 'image', string> = {
  paste: 'نص ملصوق',
  file: 'ملف نصي',
  image: 'من صورة',
};

export const LibraryView: React.FC<LibraryViewProps> = ({
  documents,
  activeDocId,
  onOpenDoc,
  onDeleteDoc,
  onNewText,
}) => {
  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">النصوص المحفوظة</h1>
          <p className="text-sm text-muted mt-1 tabular-nums">
            {documents.length === 0
              ? 'لا توجد نصوص محفوظة بعد.'
              : `${documents.length} ${documents.length === 1 ? 'نص محفوظ' : 'نصوص محفوظة'}`}
          </p>
        </div>

        <button
          type="button"
          onClick={onNewText}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-accent px-4 text-xs font-semibold text-white whitespace-nowrap cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>نص أو صورة</span>
        </button>
      </div>

      {documents.length === 0 ? (
        <div className="surface-paper rounded-2xl py-16 px-6 text-center space-y-4">
          <FolderOpen className="w-9 h-9 mx-auto text-muted opacity-50" />
          <div className="space-y-1">
            <h2 className="text-base font-semibold">مكتبتك فارغة حالياً</h2>
            <p className="text-sm text-muted max-w-sm mx-auto leading-relaxed">
              الصق نصاً مكتوباً أو ارفع صورة لصفحة ليتم حفظها هنا والعودة إليها متى شئت.
            </p>
          </div>
          <button
            type="button"
            onClick={onNewText}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-accent px-5 text-xs font-semibold text-white cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة أول نص</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {documents.map((doc) => {
            const isActive = doc.id === activeDocId;
            const readMin = estimateReadMinutes(doc.wordCount);
            const excerpt = doc.content.replace(/\s+/g, ' ').trim().slice(0, 140);

            return (
              <div
                key={doc.id}
                onClick={() => onOpenDoc(doc)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onOpenDoc(doc);
                  }
                }}
                className={`surface-paper rounded-2xl p-5 flex flex-col justify-between gap-4 text-right transition-colors cursor-pointer ${
                  isActive ? 'ring-2 ring-[var(--accent-ring)]' : 'hover:bg-[var(--paper-subtle)]/50'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs text-muted">
                    <div className="flex items-center gap-2 tabular-nums">
                      <span>{doc.langLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span>{doc.wordCount} كلمة</span>
                      <span aria-hidden="true">·</span>
                      <span>{readMin} د</span>
                      {doc.source && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{SOURCE_LABELS[doc.source]}</span>
                        </>
                      )}
                    </div>
                    {isActive && <span className="text-accent font-semibold">مفتوح</span>}
                  </div>

                  <h2 dir={doc.direction} className="font-reading text-lg font-semibold leading-snug line-clamp-1">
                    {doc.title}
                  </h2>

                  <p dir={doc.direction} className="font-reading text-sm text-muted leading-relaxed line-clamp-3">
                    {excerpt}…
                  </p>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-paper">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-accent">
                    <span>فتح للقراءة</span>
                    <ArrowLeft className="w-3.5 h-3.5" />
                  </span>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteDoc(doc.id);
                    }}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted hover:text-red-600 dark:hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
                    aria-label="حذف النص"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
