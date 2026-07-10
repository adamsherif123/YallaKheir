/* eslint-disable import/no-named-as-default-member -- i18next's documented
   API is i18next.use().init()/i18next.changeLanguage(); this rule
   misidentifies those as accidental named-export access. */
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Localization from 'expo-localization';
import i18next from 'i18next';
import { useCallback } from 'react';
import { initReactI18next, useTranslation } from 'react-i18next';
import { Alert, I18nManager } from 'react-native';

import ar from '@/locales/ar.json';
import en from '@/locales/en.json';

export type Locale = 'ar' | 'en';

const RTL_LOCALES: readonly Locale[] = ['ar'];
const STORAGE_KEY = 'yallakheir.locale';
const DEFAULT_LOCALE: Locale = 'ar';

function isRTLLocale(locale: Locale): boolean {
  return RTL_LOCALES.includes(locale);
}

function detectInitialLocale(): Locale {
  const deviceLanguage = Localization.getLocales()[0]?.languageCode;
  return deviceLanguage === 'en' ? 'en' : DEFAULT_LOCALE;
}

const initialLocale = detectInitialLocale();

i18next.use(initReactI18next).init({
  resources: {
    ar: { translation: ar },
    en: { translation: en },
  },
  lng: initialLocale,
  fallbackLng: DEFAULT_LOCALE,
  interpolation: { escapeValue: false },
});

// Boot-time setup: the native root view hasn't rendered yet, so this applies
// for the current session without needing a restart.
I18nManager.allowRTL(isRTLLocale(initialLocale));
I18nManager.forceRTL(isRTLLocale(initialLocale));

AsyncStorage.getItem(STORAGE_KEY).then((stored) => {
  if ((stored === 'ar' || stored === 'en') && stored !== i18next.language) {
    i18next.changeLanguage(stored);
    I18nManager.allowRTL(isRTLLocale(stored));
    I18nManager.forceRTL(isRTLLocale(stored));
  }
});

// I18nManager direction changes only fully re-layout native root views after
// a native process restart. expo-updates' Updates.reloadAsync() only reloads
// the JS bundle (and isn't reliably available inside Expo Go), so rather than
// fight it we prompt for a manual restart, per the brief's guidance.
function promptRestartIfDirectionChanged(nextLocale: Locale) {
  const nextIsRTL = isRTLLocale(nextLocale);
  if (nextIsRTL !== I18nManager.isRTL) {
    I18nManager.allowRTL(nextIsRTL);
    I18nManager.forceRTL(nextIsRTL);
    Alert.alert(
      'Restart required',
      'Please close and reopen the app to apply the new layout direction.',
    );
  }
}

export function useLocale() {
  const { i18n } = useTranslation();
  const locale = (i18n.language as Locale) ?? DEFAULT_LOCALE;

  const setLocale = useCallback(
    (next: Locale) => {
      i18n.changeLanguage(next);
      AsyncStorage.setItem(STORAGE_KEY, next);
      promptRestartIfDirectionChanged(next);
    },
    [i18n],
  );

  return { locale, isRTL: isRTLLocale(locale), setLocale };
}

export default i18next;
