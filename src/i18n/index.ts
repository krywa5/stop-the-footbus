import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { pl } from './locales/pl';
import { en } from './locales/en';

let initialLang: 'pl' | 'en' = 'pl';
try {
  const raw = localStorage.getItem('footbus_preferences_v1');
  if (raw) {
    const parsed = JSON.parse(raw) as { state?: { language?: 'pl' | 'en' } };
    if (parsed?.state?.language === 'en') {
      initialLang = 'en';
    }
  }
} catch {
  // default pl
}

void i18n.use(initReactI18next).init({
  resources: {
    pl: { translation: pl },
    en: { translation: en },
  },
  lng: initialLang,
  fallbackLng: 'pl',
  interpolation: {
    escapeValue: false,
  },
});

export default i18n;
