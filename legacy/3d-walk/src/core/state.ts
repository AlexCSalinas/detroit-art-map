/** Persistent player data: character look and passport stamps. */

export type Accessory = 'cap' | 'backpack' | 'both';

export interface Look { body: string; accessory: Accessory; accent: string; skin: string }

const LOOK_KEY = 'a2det.look.v1';
const STAMP_KEY = 'a2det.stamps.v1';

export const DEFAULT_LOOK: Look = { body: '#FFCB05', accessory: 'both', accent: '#00274C', skin: '#d9a77c' };

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch { return fallback; }
}
function write(key: string, v: unknown) {
  try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* private mode: keep in memory */ }
}

export const state = {
  look: read<Look>(LOOK_KEY, DEFAULT_LOOK),
  stamps: new Set<string>(read<{ ids: string[] }>(STAMP_KEY, { ids: [] }).ids),
  saveLook(l: Look) { this.look = l; write(LOOK_KEY, l); },
  addStamp(id: string) { this.stamps.add(id); write(STAMP_KEY, { ids: [...this.stamps] }); },
  resetStamps() { this.stamps.clear(); write(STAMP_KEY, { ids: [] }); },
};
