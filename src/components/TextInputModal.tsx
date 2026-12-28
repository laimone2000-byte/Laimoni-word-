import React from 'react';
import { X } from 'lucide-react';
import type { ReadingDocument } from '../types';
import { TextComposer } from './TextComposer';

interface TextInputModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (doc: ReadingDocument) => void;
}

export const TextInputModal: React.FC<TextInputModalProps> = ({ open, onClose, onSubmit }) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 sm:p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="surface-paper w-full sm:max-w-2xl rounded-t-3xl sm:rounded-2xl shadow-2xl overflow-hidden animate-sheet-up sm:animate-panel-in max-h-[92dvh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden w-10 h-1.5 rounded-full bg-[var(--paper-border)] mx-auto mt-3 shrink-0" />

        <div className="flex items-center justify-between gap-4 px-5 sm:px-6 pt-4 pb-3 border-b border-paper shrink-0">
          <div>
            <h2 className="text-lg font-semibold">إضافة نص أو صورة</h2>
            <p className="text-xs text-muted mt-0.5">
              الصق نصاً مكتوباً أو ارفع صورة لصفحة أو لقطة شاشة للقراءة والترجمة الفورية.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg hover:bg-[var(--paper-subtle)] text-muted shrink-0 cursor-pointer"
            aria-label="إغلاق"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6 pb-safe overflow-y-auto">
          <TextComposer
            compact
            onCancel={onClose}
            onSubmit={(doc) => {
              onSubmit(doc);
              onClose();
            }}
          />
        </div>
      </div>
    </div>
  );
};
