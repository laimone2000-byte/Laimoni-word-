export type SelectionType = 'word' | 'phrase' | 'sentence';

export type ReadingMode = 'word' | 'sentence';

export type ReaderTheme = 'light' | 'sepia' | 'dark';

export type FontScale = 'sm' | 'md' | 'lg' | 'xl';

export type TargetLang = 'ar' | 'en' | 'fr';

export type AppTab = 'reader' | 'vocab' | 'library';

export interface WordDetails {
  literal: string;
  partOfSpeech: string;
  baseForm: string;
  pronunciation: string;
  note: string;
  synonyms: string[];
}

export interface TranslationResult {
  translation: string;
  detectedLang: string;
  detectedLangName: string;
  cached?: boolean;
  details?: WordDetails;
}

export interface SelectionPayload {
  id: string;
  selectedText: string;
  contextSentence: string;
  selectionType: SelectionType;
  tokenKey?: string;
}

export interface SavedWord {
  id: string;
  selectedText: string;
  translation: string;
  contextSentence: string;
  selectionType: SelectionType;
  partOfSpeech: string;
  baseForm: string;
  pronunciation: string;
  detectedLang: string;
  detectedLangName: string;
  targetLang: TargetLang;
  note: string;
  savedAt: number;
}

export interface ReadingDocument {
  id: string;
  title: string;
  content: string;
  direction: 'ltr' | 'rtl';
  langHint: string;
  langLabel: string;
  wordCount: number;
  updatedAt: number;
  source?: 'paste' | 'file' | 'image';
}

export interface WordToken {
  id: string;
  text: string;
  cleanWord: string;
  isWord: boolean;
}

export interface ParsedSentence {
  id: string;
  paragraphIndex: number;
  sentenceIndex: number;
  rawText: string;
  tokens: WordToken[];
}

export interface ParsedParagraph {
  id: string;
  index: number;
  sentences: ParsedSentence[];
}
