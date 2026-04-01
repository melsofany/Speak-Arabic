import { createContext, useContext, useState, useEffect, ReactNode } from "react";
import { translations, Lang, TranslationKey } from "./translations";

interface I18nContextValue {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (key: TranslationKey) => string;
  te: (key: TranslationKey, subKey: string) => string;
  dir: "ltr" | "rtl";
}

const I18nContext = createContext<I18nContextValue | null>(null);

const STORAGE_KEY = "arb_lang";

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      return stored === "ar" || stored === "en" ? stored : "en";
    } catch {
      return "en";
    }
  });

  const dir: "ltr" | "rtl" = lang === "ar" ? "rtl" : "ltr";

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, lang); } catch {}
    document.documentElement.setAttribute("dir", dir);
    document.documentElement.setAttribute("lang", lang);
    if (lang === "ar") {
      document.documentElement.style.fontFamily =
        "'Cairo', system-ui, sans-serif";
    } else {
      document.documentElement.style.fontFamily = "";
    }
  }, [lang, dir]);

  const setLang = (l: Lang) => setLangState(l);

  const t = (key: TranslationKey): string => {
    const val = (translations[lang] as Record<string, unknown>)[key];
    return typeof val === "string" ? val : key;
  };

  const te = (key: TranslationKey, subKey: string): string => {
    const obj = (translations[lang] as Record<string, unknown>)[key];
    if (obj && typeof obj === "object") {
      const sub = (obj as Record<string, string>)[subKey];
      return sub ?? subKey;
    }
    return subKey;
  };

  return (
    <I18nContext.Provider value={{ lang, setLang, t, te, dir }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n must be used inside I18nProvider");
  return ctx;
}
