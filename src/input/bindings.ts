/** Key and button bindings, their defaults, and the labels printed on key caps. */
export type Action = 'left' | 'right' | 'up' | 'down' | 'jump' | 'act' | 'pin';
export const ACTIONS: Action[] = ['left', 'right', 'up', 'down', 'jump', 'act', 'pin'];
export const ACTION_NAMES: Record<Action, string> = { left: 'LEFT', right: 'RIGHT', up: 'UP', down: 'DOWN', jump: 'JUMP', act: 'SPECIAL', pin: 'PIN' };
export type PadAction = 'jump' | 'act' | 'pin';
export const PAD_ACTIONS: PadAction[] = ['jump', 'act', 'pin'];
export type KeySet = Record<Action, string[]>;
export type PadMap = Record<PadAction, number[]>;
export interface Bindings { keys: KeySet[]; pad: PadMap; }

export const SET_NAMES = ['LEFT KEYS', 'ARROW KEYS', 'MIDDLE KEYS'];

/**
 * Three hands on one keyboard. No Ctrl, Alt, Shift or Meta anywhere: they complete browser
 * shortcuts and Shift wakes Sticky Keys. The sets share no key. The up key also jumps.
 */
export const defaultBindings = (): Bindings => ({
  keys: [
    { left: ['KeyA'], right: ['KeyD'], up: ['KeyW'], down: ['KeyS'], jump: ['Space', 'KeyW'], act: ['KeyE'], pin: ['KeyQ'] },
    { left: ['ArrowLeft'], right: ['ArrowRight'], up: ['ArrowUp'], down: ['ArrowDown'], jump: ['Enter', 'ArrowUp'], act: ['Slash', 'Numpad1'], pin: ['Period', 'Numpad2'] },
    { left: ['KeyJ'], right: ['KeyL'], up: ['KeyI'], down: ['KeyK'], jump: ['KeyM', 'KeyI'], act: ['KeyO'], pin: ['KeyU'] },
  ],
  pad: { jump: [0], act: [2, 1], pin: [3, 5] },
});

const UNBINDABLE = /^(Escape|F\d+|Tab|CapsLock|ContextMenu|PrintScreen|ScrollLock|Pause|NumLock|(Control|Alt|Shift|Meta|OS)(Left|Right)?)$/;
export const bindable = (code: string): boolean => !!code && code !== 'Unidentified' && !UNBINDABLE.test(code);

/** Up and jump may share a key; nothing else in the whole keyboard may. */
const mayShare = (s1: number, a: Action, s2: number, b: Action) => s1 === s2 && ((a === 'up' && b === 'jump') || (a === 'jump' && b === 'up'));

/** Bind one key. Whoever held it before loses it, and gets the old key if that would leave them with none. */
export function bindKey(b: Bindings, set: number, action: Action, code: string): boolean {
  if (!bindable(code)) return false;
  const old = b.keys[set][action];
  const spare = old.filter((c) => c !== code && !ACTIONS.some((a) => a !== action && b.keys[set][a].includes(c)));
  b.keys.forEach((k, s) => ACTIONS.forEach((a) => {
    if ((s === set && a === action) || mayShare(set, action, s, a) || !k[a].includes(code)) return;
    k[a] = k[a].filter((c) => c !== code);
    if (!k[a].length) k[a] = [spare[0] ?? old[0]];
  }));
  b.keys[set][action] = [code];
  return true;
}
export function bindPad(b: Bindings, action: PadAction, button: number): boolean {
  // Start, select, guide and the d-pad keep their jobs.
  if (button < 0 || (button > 7 && button < 10) || button > 11) return false;
  const old = b.pad[action];
  for (const a of PAD_ACTIONS) if (a !== action && b.pad[a].includes(button)) {
    b.pad[a] = b.pad[a].filter((n) => n !== button);
    if (!b.pad[a].length) b.pad[a] = [old.find((n) => n !== button) ?? 0];
  }
  b.pad[action] = [button];
  return true;
}

const strings = (v: unknown): v is string[] => Array.isArray(v) && v.length > 0 && v.every((s) => typeof s === 'string' && bindable(s));
/** Accept only complete, sane bindings from storage. */
export function cleanBindings(v: unknown): Bindings {
  const d = defaultBindings(), b = v as Partial<Bindings> | null;
  if (!b || typeof b !== 'object') return d;
  const keysOk = Array.isArray(b.keys) && b.keys.length === 3 && b.keys.every((k) => k && ACTIONS.every((a) => strings(k[a])));
  const padOk = !!b.pad && PAD_ACTIONS.every((a) => Array.isArray(b.pad![a]) && b.pad![a].length > 0 && b.pad![a].every((n) => Number.isInteger(n) && n >= 0 && n < 20));
  return { keys: keysOk ? b.keys! : d.keys, pad: padOk ? b.pad! : d.pad };
}

const NAMES: Record<string, string> = {
  ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Space: 'SPACE', Enter: 'ENTER', Slash: '/', Period: '.', Comma: ',', Semicolon: ';',
  Quote: "'", BracketLeft: '[', BracketRight: ']', Backslash: '\\', Minus: '-', Equal: '=', Backquote: '`', Backspace: 'BKSP', Delete: 'DEL', Insert: 'INS',
  Home: 'HOME', End: 'END', PageUp: 'PGUP', PageDown: 'PGDN', NumpadEnter: 'NUM ENT', NumpadAdd: 'NUM +', NumpadSubtract: 'NUM -', NumpadMultiply: 'NUM *',
  NumpadDivide: 'NUM /', NumpadDecimal: 'NUM .', IntlBackslash: '<', Escape: 'ESC',
};
/** Filled in from the browser when it can say what the keys really print (AZERTY, QWERTZ...). */
const layout = new Map<string, string>();
export async function loadKeyboardLayout(): Promise<void> {
  try {
    const kb = (navigator as unknown as { keyboard?: { getLayoutMap?(): Promise<Iterable<[string, string]>> } }).keyboard;
    for (const [code, ch] of (await kb?.getLayoutMap?.()) ?? []) if (/^[\x21-\x7e]$/.test(ch)) layout.set(code, ch.toUpperCase());
  } catch { /* The defaults are right for QWERTY. */ }
}
export const keyLabel = (code: string): string =>
  layout.get(code) ?? NAMES[code] ?? code.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'NUM ').toUpperCase();

export type PadStyle = 'xbox' | 'ps' | 'nintendo' | 'generic';
export function padStyle(id: string): PadStyle {
  if (/054c|dualsense|dualshock|playstation|^wireless controller/i.test(id)) return 'ps';
  if (/057e|nintendo|joy-?con|switch|^pro controller/i.test(id)) return 'nintendo';
  if (/045e|xbox|xinput|x-box/i.test(id)) return 'xbox';
  return 'generic';
}
const PAD_LABELS: Record<PadStyle, string[]> = {
  xbox: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'VIEW', 'MENU', 'LS', 'RS'],
  ps: ['✕', '○', '□', '△', 'L1', 'R1', 'L2', 'R2', 'CREATE', 'OPTIONS', 'L3', 'R3'],
  nintendo: ['B', 'A', 'Y', 'X', 'L', 'R', 'ZL', 'ZR', '-', '+', 'LS', 'RS'],
  generic: ['A', 'B', 'X', 'Y', 'L1', 'R1', 'L2', 'R2', 'SELECT', 'START', 'L3', 'R3'],
};
export const padLabel = (n: number, style: PadStyle): string => PAD_LABELS[style][n] ?? `B${n + 1}`;
