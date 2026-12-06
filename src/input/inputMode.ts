import { useSyncExternalStore } from 'react';
import { promptsFor, type InputFamily, type PadFamily, type PromptSet } from './padMap';

/**
 * Which kind of input the player used last. Touch is the default, so a phone behaves
 * exactly as before. A key press or pad input flips it, which hides the on-screen
 * fire and move controls; a touch or a mouse click flips it back.
 */
export type InputMode = 'touch' | 'mouse' | 'keyboard' | 'pad';

export interface InputState {
  mode: InputMode;
  family: PadFamily;
  /** A short message such as "Xbox controller connected". */
  notice: { text: string; id: number } | null;
}

let state: InputState = { mode: 'touch', family: 'xbox', notice: null };
let noticeId = 0;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of [...listeners]) listener();
}

export function getInputState(): InputState {
  return state;
}

export function subscribeInput(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function setInputMode(mode: InputMode, family?: PadFamily): void {
  const nextFamily = family ?? state.family;
  if (state.mode === mode && state.family === nextFamily) return;
  state = { ...state, mode, family: nextFamily };
  emit();
}

export function postNotice(text: string): void {
  noticeId += 1;
  state = { ...state, notice: { text, id: noticeId } };
  emit();
}

export function clearNotice(id: number): void {
  if (state.notice?.id !== id) return;
  state = { ...state, notice: null };
  emit();
}

/** Test hook: put the store back to its first-launch state. */
export function resetInputState(): void {
  state = { mode: 'touch', family: 'xbox', notice: null };
  emit();
}

export function useInputState(): InputState {
  return useSyncExternalStore(subscribeInput, getInputState, getInputState);
}

/** On-screen fire, stick and aim controls show for touch and mouse; keyboard and pad play without them. */
export function touchControlsVisible(mode: InputMode): boolean {
  return mode === 'touch' || mode === 'mouse';
}

export function inputFamily(input: Pick<InputState, 'mode' | 'family'>): InputFamily {
  return input.mode === 'pad' ? input.family : 'keyboard';
}

export function currentPrompts(input: Pick<InputState, 'mode' | 'family'>): PromptSet {
  return promptsFor(inputFamily(input));
}
