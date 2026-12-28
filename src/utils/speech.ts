const LANG_LOCALE_MAP: Record<string, string> = {
  en: 'en-US',
  fr: 'fr-FR',
  es: 'es-ES',
  de: 'de-DE',
  it: 'it-IT',
  tr: 'tr-TR',
  pt: 'pt-PT',
  ar: 'ar-SA',
  ru: 'ru-RU',
};

export function canSpeak(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function speakText(text: string, langCode?: string): boolean {
  if (!canSpeak() || !text.trim()) return false;

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text.trim());
    const locale = (langCode && LANG_LOCALE_MAP[langCode.toLowerCase()]) || langCode || 'en-US';
    utterance.lang = locale;
    utterance.rate = 0.92;

    const voices = window.speechSynthesis.getVoices();
    const prefix = locale.split('-')[0].toLowerCase();
    const matched =
      voices.find((v) => v.lang.toLowerCase() === locale.toLowerCase()) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(prefix));
    if (matched) {
      utterance.voice = matched;
    }

    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    return false;
  }
}
