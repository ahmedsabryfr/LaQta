// What finishing an inline text edit does to the shape. Shared by Enter, Escape and click-outside.

export type TextCommit =
  /** Save the text, recording history. */
  | { kind: 'save'; text: string }
  /** Nothing changed: keep the shape as it was, without a history entry. */
  | { kind: 'unchanged'; text: string }
  /** A new text left empty: drop it. It was never committed, so history is untouched. */
  | { kind: 'discard' }
  /** An existing text cleared: delete it, recording history so undo brings it back. */
  | { kind: 'delete' };

export const resolveTextCommit = (
  value: string,
  isNewText: boolean,
  previousText: string | undefined
): TextCommit => {
  const text = value.trim();
  if (!text) return isNewText ? { kind: 'discard' } : { kind: 'delete' };
  if (!isNewText && text === (previousText ?? '').trim()) return { kind: 'unchanged', text };
  return { kind: 'save', text };
};
