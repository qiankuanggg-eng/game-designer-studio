import type { zh } from "./zh";

/**
 * Minimal, dependency-free i18n. Keys are the English source strings, so the
 * English UI needs no dictionary. Every key must exist in `zh` — `MsgKey` is
 * derived from it, so a missing Chinese translation is a compile error.
 *
 * Templates use {name} placeholders. A param can itself be a message
 * descriptor (e.g. a translatable field label), resolved recursively.
 */

export type Lang = "en" | "zh";
export type MsgKey = keyof typeof zh;
export type MsgParam = string | number | Msg;
export interface Msg {
  k: MsgKey;
  p?: Record<string, MsgParam>;
}

/** The Chinese dictionary is code-split and loaded on demand (see lang.ts); English needs none. */
let zhDict: Readonly<Record<string, string>> | null = null;
export const registerZh = (d: Readonly<Record<string, string>>) => void (zhDict = d);
export const loadZh = async () => registerZh((await import("./zh")).zh);

export const msg = (k: MsgKey, p?: Record<string, MsgParam>): Msg => (p ? { k, p } : { k });

const isMsg = (v: unknown): v is Msg => typeof v === "object" && v !== null && "k" in v;

export function translate(lang: Lang, key: MsgKey, params?: Record<string, MsgParam>): string {
  const template: string = (lang === "zh" && zhDict?.[key]) || key;
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (whole, name: string) => {
    const v = params[name];
    if (v === undefined) return whole;
    return isMsg(v) ? translate(lang, v.k, v.p) : String(v);
  });
}

export const format = (m: Msg, lang: Lang): string => translate(lang, m.k, m.p);

/** Placeholder names in a template, for consistency checks. */
export const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!).sort();
