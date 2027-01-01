export type TextSpeed = 'slow' | 'medium' | 'fast' | 'instant';

export interface MessageSettings {
  speed: TextSpeed;
  keep: boolean;
  reducedEffects: boolean;
}

export const DEFAULT_MESSAGES: MessageSettings = { speed: 'medium', keep: false, reducedEffects: false };
const MESSAGE_KEY = 'alien-shooter:messages';

export function parseMessageSettings(raw: string | null): MessageSettings {
  if (!raw) return { ...DEFAULT_MESSAGES };
  try {
    const value = JSON.parse(raw) as Partial<MessageSettings> | null;
    if (!value || typeof value !== 'object') return { ...DEFAULT_MESSAGES };
    const speed: TextSpeed = value.speed === 'slow' || value.speed === 'fast' || value.speed === 'instant' ? value.speed : 'medium';
    return { speed, keep: value.keep === true, reducedEffects: value.reducedEffects === true };
  } catch {
    return { ...DEFAULT_MESSAGES };
  }
}

/** Delay in milliseconds for the story typewriter. Zero reveals all text. */
export function typewriterMs(speed: TextSpeed): number {
  return speed === 'instant' ? 0 : speed === 'slow' ? 35 : speed === 'fast' ? 9 : 18;
}

/** How long a line stays up. Longer lines and the slow step both wait longer. */
export function messageSeconds(text: string, speed: TextSpeed): number {
  const per = speed === 'slow' ? 0.08 : speed === 'fast' ? 0.03 : 0.05;
  const floor = speed === 'slow' ? 2.4 : speed === 'fast' ? 1.05 : 1.6;
  return Math.min(14, Math.max(floor, text.length * per));
}

export async function loadMessageSettings(store: { getItem(key: string): Promise<string | null> }): Promise<MessageSettings> {
  return parseMessageSettings(await store.getItem(MESSAGE_KEY));
}

export async function saveMessageSettings(
  store: { setItem(key: string, value: string): Promise<void> },
  settings: MessageSettings,
): Promise<void> {
  await store.setItem(MESSAGE_KEY, JSON.stringify(settings));
}
