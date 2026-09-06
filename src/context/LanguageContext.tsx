"use client";

import React, { createContext, useContext, useState, useEffect, ReactNode } from "react";
import { en } from "../i18n/dictionaries/en";
import { hi } from "../i18n/dictionaries/hi";
import { ml } from "../i18n/dictionaries/ml";

type Language = "en" | "hi" | "ml";
type Dictionary = typeof en;

interface LanguageContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (key: string) => string;
}

const dictionaries: Record<Language, Dictionary> = {
  en,
  hi,
  ml,
};

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

export const LanguageProvider = ({ children }: { children: ReactNode }) => {
  const [language, setLanguageState] = useState<Language>("en");

  useEffect(() => {
    const saved = localStorage.getItem("upsaathi_language") as Language;
    if (saved && (saved === "en" || saved === "hi" || saved === "ml")) {
      setLanguageState(saved);
    }
  }, []);

  const setLanguage = (lang: Language) => {
    setLanguageState(lang);
    localStorage.setItem("upsaathi_language", lang);
  };

  const t = (key: string): string => {
    const keys = key.split(".");
    let current: any = dictionaries[language];
    
    for (const k of keys) {
      if (current[k] === undefined) {
        console.warn(`Translation key missing for ${language}: ${key}`);
        // Fallback to English
        let fallback: any = en;
        for (const fk of keys) {
          if (fallback[fk] === undefined) return key;
          fallback = fallback[fk];
        }
        return fallback;
      }
      current = current[k];
    }
    
    return current;
  };

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
};

export const useLanguage = () => {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error("useLanguage must be used within a LanguageProvider");
  }
  return context;
};
