import type { BotSkill } from '../bots/bot.ts';
import { cleanBindings, defaultBindings, type Bindings } from '../input/bindings.ts';

export interface Settings {
  /** 0..10 */
  master: number; music: number; sfx: number;
  reduceFlashing: boolean;
  shake: boolean;
  zoom: boolean;
  botSkill: BotSkill;
  bindings: Bindings;
}
export const SKILLS: BotSkill[] = ['easy', 'normal', 'hard'];
const KEY = 'reality-glitch/settings';

export const defaultSettings = (calm = false): Settings => ({
  master: 8, music: 7, sfx: 9, reduceFlashing: calm, shake: true, zoom: true, botSkill: 'normal', bindings: defaultBindings(),
});

type Store = Pick<Storage, 'getItem' | 'setItem'>;
/** Reading `localStorage` can itself throw (blocked cookies, some file:// pages). */
export function browserStore(): Store | null {
  try { return globalThis.localStorage ?? null; } catch { return null; }
}
export const prefersCalm = (): boolean => {
  try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
};

/** Stored settings over the defaults. On a first run, a system-wide wish for less motion is honoured. */
export function loadSettings(store: Store | null = browserStore(), calm: () => boolean = prefersCalm): Settings {
  let raw: unknown = null;
  try { raw = JSON.parse(store?.getItem(KEY) ?? 'null'); } catch { /* Missing or damaged: start fresh. */ }
  if (!raw || typeof raw !== 'object') return defaultSettings(calm());
  const s = raw as Record<string, unknown>, d = defaultSettings();
  const level = (v: unknown, or: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(10, Math.round(v))) : or);
  const flag = (v: unknown, or: boolean) => (typeof v === 'boolean' ? v : or);
  return {
    master: level(s.master, d.master), music: level(s.music, d.music), sfx: level(s.sfx, d.sfx),
    reduceFlashing: flag(s.reduceFlashing, calm()), shake: flag(s.shake, d.shake), zoom: flag(s.zoom, d.zoom),
    botSkill: SKILLS.includes(s.botSkill as BotSkill) ? (s.botSkill as BotSkill) : d.botSkill,
    bindings: cleanBindings(s.bindings),
  };
}
export function saveSettings(s: Settings, store: Store | null = browserStore()): void {
  try { store?.setItem(KEY, JSON.stringify(s)); } catch { /* Full or blocked: settings last for this visit. */ }
}
