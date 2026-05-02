type SupportedLanguage = 'en' | 'hi';

export function getDeviceLanguage(): SupportedLanguage {
  const locale = Intl.DateTimeFormat().resolvedOptions().locale ?? 'en';
  return locale.toLowerCase().startsWith('hi') ? 'hi' : 'en';
}

export function getMessages<T>(enMessages: T, hiMessages: T, language: SupportedLanguage): T {
  return language === 'hi' ? hiMessages : enMessages;
}
