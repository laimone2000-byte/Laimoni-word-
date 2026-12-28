import type { ParsedParagraph, ParsedSentence, WordToken } from '../types';

const ABBREVIATIONS = new Set([
  'mr.',
  'mrs.',
  'ms.',
  'dr.',
  'prof.',
  'st.',
  'vs.',
  'etc.',
  'e.g.',
  'i.e.',
  'no.',
  'fig.',
  'jan.',
  'feb.',
  'mar.',
  'apr.',
  'aug.',
  'sept.',
  'oct.',
  'nov.',
  'dec.',
  'm.',
  'mme.',
  'mlle.',
  'av.',
  'bd.',
  'env.',
  'ex.',
]);

/**
 * Splits a single paragraph into sentences while respecting common English/French abbreviations.
 */
function splitSentences(paragraph: string): string[] {
  const sentences: string[] = [];
  let start = 0;

  for (let i = 0; i < paragraph.length; i++) {
    const ch = paragraph[i];
    if (ch !== '.' && ch !== '!' && ch !== '?' && ch !== '؟' && ch !== '…') {
      continue;
    }

    // Include closing quotes/brackets/ellipsis right after punctuation
    let end = i + 1;
    while (
      end < paragraph.length &&
      (paragraph[end] === '.' ||
        paragraph[end] === '!' ||
        paragraph[end] === '?' ||
        paragraph[end] === '"' ||
        paragraph[end] === "'" ||
        paragraph[end] === '”' ||
        paragraph[end] === '’' ||
        paragraph[end] === '»' ||
        paragraph[end] === ')')
    ) {
      end++;
    }

    const nextChar = paragraph[end];
    const isEndOfText = end >= paragraph.length;
    const isWhitespaceNext = nextChar === ' ' || nextChar === '\t';

    if (!isEndOfText && !isWhitespaceNext) {
      continue;
    }

    // Skip abbreviations like "Dr." or "M." or "e.g."
    if (ch === '.') {
      const before = paragraph.slice(start, i + 1).trim();
      const lastWordMatch = before.match(/([A-Za-zÀ-ÖØ-öø-ÿ]+\.)$/);
      if (lastWordMatch && ABBREVIATIONS.has(lastWordMatch[1].toLowerCase())) {
        continue;
      }
      // Skip decimal numbers like 3.14 or initials like "J."
      if (/\b[A-Z]\.$/.test(before)) {
        continue;
      }
    }

    // Include trailing whitespace with the current sentence for exact spacing
    while (end < paragraph.length && (paragraph[end] === ' ' || paragraph[end] === '\t')) {
      end++;
    }

    const piece = paragraph.slice(start, end);
    if (piece.trim().length > 0) {
      sentences.push(piece);
    }
    start = end;
    i = end - 1;
  }

  if (start < paragraph.length) {
    const rest = paragraph.slice(start);
    if (rest.trim().length > 0) {
      sentences.push(rest);
    }
  }

  return sentences.length > 0 ? sentences : [paragraph];
}

// Matches Unicode word runs (including Latin accents, apostrophes inside words like French l'amour / English don't, hyphenated words)
const TOKEN_REGEX = /([\p{L}\p{M}]+(?:['’\-][\p{L}\p{M}]+)*)|([^\p{L}\p{M}]+)/gu;

function tokenizeSentence(sentence: string, sentenceId: string): WordToken[] {
  const tokens: WordToken[] = [];
  TOKEN_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = TOKEN_REGEX.exec(sentence)) !== null) {
    const raw = match[0];
    const isWord = Boolean(match[1]);
    tokens.push({
      id: `${sentenceId}-t${idx}`,
      text: raw,
      cleanWord: raw.trim(),
      isWord,
    });
    idx++;
  }

  return tokens;
}

export function parseDocumentText(content: string): ParsedParagraph[] {
  const normalized = content.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  if (!normalized) return [];

  const rawParagraphs = normalized
    .split(/\n{1,}/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);

  return rawParagraphs.map((paraText, pIdx) => {
    const sentenceStrings = splitSentences(paraText);
    const sentences: ParsedSentence[] = sentenceStrings.map((sText, sIdx) => {
      const id = `p${pIdx}-s${sIdx}`;
      return {
        id,
        paragraphIndex: pIdx,
        sentenceIndex: sIdx,
        rawText: sText.trim(),
        tokens: tokenizeSentence(sText, id),
      };
    });

    return {
      id: `p${pIdx}`,
      index: pIdx,
      sentences,
    };
  });
}

export function countWords(text: string): number {
  const matches = text.match(/[\p{L}\p{M}]+(?:['’\-][\p{L}\p{M}]+)*/gu);
  return matches ? matches.length : 0;
}

export function estimateReadMinutes(wordCount: number): number {
  return Math.max(1, Math.round(wordCount / 180));
}

export function detectDirection(text: string): 'ltr' | 'rtl' {
  const rtlMatches = (text.match(/[\u0591-\u07FF\uFB1D-\uFDFD\uFE70-\uFEFC]/g) || []).length;
  const ltrMatches = (text.match(/[A-Za-zÀ-ÖØ-öø-ÿ]/g) || []).length;
  return rtlMatches > ltrMatches ? 'rtl' : 'ltr';
}

export function detectLanguageHint(text: string): { code: string; label: string } {
  const sample = text.slice(0, 800).toLowerCase();

  const arabicCount = (sample.match(/[\u0600-\u06FF]/g) || []).length;
  const latinCount = (sample.match(/[a-zà-öø-ÿ]/g) || []).length;
  if (arabicCount > latinCount) {
    return { code: 'ar', label: 'العربية' };
  }

  // Distinct French diacritics & common stopwords
  const frScore =
    (sample.match(/[éèêëàâçîïôùûüœæ]/g) || []).length * 2 +
    (sample.match(/\b(le|la|les|des|une|dans|pour|que|qui|est|sont|avec|mais|pas|plus|nous|vous|cette|ces|aux|sur)\b/g) || []).length * 1.5;

  const esScore =
    (sample.match(/[ñ¿¡áíóú]/g) || []).length * 2.2 +
    (sample.match(/\b(el|los|las|una|para|pero|como|está|están|sobre|entre|más|por)\b/g) || []).length * 1.5;

  const deScore =
    (sample.match(/[äöüß]/g) || []).length * 2.5 +
    (sample.match(/\b(der|die|das|und|ist|nicht|eine|einem|mit|für|auf|sich)\b/g) || []).length * 1.5;

  const enScore =
    (sample.match(/\b(the|and|that|with|from|this|have|which|their|would|about|there|into|more|been|when|they|what)\b/g) || []).length * 1.8;

  const scores = [
    { code: 'fr', label: 'الفرنسية', score: frScore },
    { code: 'en', label: 'الإنجليزية', score: enScore },
    { code: 'es', label: 'الإسبانية', score: esScore },
    { code: 'de', label: 'الألمانية', score: deScore },
  ].sort((a, b) => b.score - a.score);

  if (scores[0].score >= 3) {
    return { code: scores[0].code, label: scores[0].label };
  }

  return { code: 'auto', label: 'لغة أجنبية' };
}

export function normalizeWordKey(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/^[^\p{L}\p{M}\p{N}]+|[^\p{L}\p{M}\p{N}]+$/gu, '');
}
