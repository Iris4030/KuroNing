export interface WaterSoundChoice { key: string; name: string }

export const WATER_SOUND_DATABASE = 'kuroning-water-countdown-sound';
const CHOICES_KEY = 'kuroning-water-sound-choices';
const SELECTED_KEY = 'kuroning-water-sound-selected';

export function readWaterSoundChoices(): WaterSoundChoice[] {
  try {
    const value = JSON.parse(localStorage.getItem(CHOICES_KEY) ?? '[]') as unknown;
    if (!Array.isArray(value)) return [];
    return value.filter((item): item is WaterSoundChoice => Boolean(item && typeof item === 'object' &&
      typeof (item as WaterSoundChoice).key === 'string' && (item as WaterSoundChoice).key &&
      typeof (item as WaterSoundChoice).name === 'string' && (item as WaterSoundChoice).name));
  } catch { return []; }
}

export function saveWaterSoundChoices(choices: WaterSoundChoice[]): void {
  try { localStorage.setItem(CHOICES_KEY, JSON.stringify(choices)); } catch { /* Local audio remains usable for this session. */ }
}

/** Keep the old single custom water chime available after upgrading. */
export function migrateLegacyWaterSound(name: string, key: string): WaterSoundChoice[] {
  const choices = readWaterSoundChoices();
  if (name !== '默认轻铃声' && !choices.some(choice => choice.key === key)) {
    choices.push({ key, name });saveWaterSoundChoices(choices);
  }
  return choices;
}

export function readSelectedWaterSoundKey(): string {
  try { return localStorage.getItem(SELECTED_KEY) || 'reminder'; } catch { return 'reminder'; }
}

export function saveSelectedWaterSoundKey(key: string): void {
  try { localStorage.setItem(SELECTED_KEY, key); } catch { /* Default to the live session selection. */ }
}

export function makeWaterSoundKey(): string {
  try { return `water-${crypto.randomUUID()}`; } catch { return `water-${Date.now()}-${Math.random().toString(36).slice(2)}`; }
}
