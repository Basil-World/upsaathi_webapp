"use client";

import { useQueries } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Language } from "../../convex/language";

const QUERY = { language: { query: api.teddyLanguage.get, args: {} } };

/** What the teddy speaks. English until that is known, also when it can't be read. */
export function useTeddyLanguage(): Language {
  const { language } = useQueries(QUERY) as { language: Language | Error | undefined };
  return language === "ml" ? "ml" : "en";
}
