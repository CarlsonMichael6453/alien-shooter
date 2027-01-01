import { promptsFor, type InputFamily } from './padMap';

export interface HintItem {
  keys: string[];
  label: string;
}

export type HintContext = 'play' | 'menu';

/** The prompt strip along the bottom of the screen. */
export function hintItems(context: HintContext, family: InputFamily, canBack: boolean): HintItem[] {
  const p = promptsFor(family);
  if (context === 'play') {
    return [
      { keys: [p.fire], label: 'Fire' },
      { keys: [...p.slots], label: 'Power-ups' },
      { keys: [p.pause], label: 'Pause' },
    ];
  }
  const items: HintItem[] = [
    { keys: [p.menuMove], label: 'Move' },
    { keys: [p.confirm], label: 'Select' },
  ];
  if (canBack) items.push({ keys: [p.back], label: 'Back' });
  return items;
}

/** Copy for the first-run tutorial, by input family. */
export function tutorialLine(cue: 'move' | 'fire' | 'power', family: InputFamily): { title: string; detail: string } {
  const p = promptsFor(family);
  if (cue === 'move') {
    return family === 'keyboard'
      ? { title: 'Use WASD or the arrow keys to move', detail: '' }
      : { title: 'Push the left stick to move', detail: 'The d-pad works too' };
  }
  if (cue === 'fire') {
    return family === 'keyboard'
      ? { title: 'Hold Space to fire', detail: '' }
      : { title: `Hold ${p.fire} to fire`, detail: `${p.confirm} fires too` };
  }
  return family === 'keyboard'
    ? { title: 'Press 1, 2 or 3 to use a power-up', detail: '' }
    : { title: `Press ${p.slots[0]}, ${p.slots[1]} or ${p.slots[2]} to use a power-up`, detail: 'Left to right across the slots' };
}

/** Controls reference in Settings, by input family. */
export function menuBody(family: InputFamily | null): string {
  if (family === null) return 'Drag to move. Hold the fire button. Pick up a power-up, then tap it.';
  const p = promptsFor(family);
  if (family === 'keyboard') return 'WASD or arrows to move. Hold Space to fire. Press 1, 2 or 3 to use a power-up.';
  return `Left stick to move. Hold ${p.fire} to fire. ${p.slots[0]}, ${p.slots[1]} and ${p.slots[2]} use power-ups.`;
}
