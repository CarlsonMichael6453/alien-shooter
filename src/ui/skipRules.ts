/** First tap on a line that is still typing finishes it; a tap on a finished line moves on. */
export function skipAction(typing: boolean, done: boolean): 'finish' | 'advance' {
  return typing && !done ? 'finish' : 'advance';
}

interface KeyLike {
  code?: string;
  key?: string;
  repeat?: boolean;
  altKey?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
  target?: unknown;
}

/** Space or Enter skips a line on desktop. A held key (auto-repeat) never skips. */
export function isSkipKey(event: KeyLike): boolean {
  if (event.repeat || event.altKey || event.ctrlKey || event.metaKey) return false;
  const target = event.target as { tagName?: string; isContentEditable?: boolean } | null | undefined;
  const tag = target?.tagName?.toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || target?.isContentEditable) return false;
  return event.code === 'Space' || event.code === 'Enter' || event.code === 'NumpadEnter' || event.key === 'Enter' || event.key === ' ';
}
