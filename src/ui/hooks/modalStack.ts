// Open modals, innermost last. Only the topmost one traps Tab and handles Escape.

const stack: symbol[] = [];

/** Registers a newly opened modal as the topmost one and returns its id. */
export const pushModal = (): symbol => {
  const id = Symbol('modal');
  stack.push(id);
  return id;
};

/** Removes a closed modal, wherever it is in the stack. */
export const removeModal = (id: symbol): void => {
  const index = stack.indexOf(id);
  if (index !== -1) stack.splice(index, 1);
};

export const isTopModal = (id: symbol): boolean => stack[stack.length - 1] === id;

/**
 * Whether this modal should act on an Escape keydown: it is the topmost modal and no other
 * handler has taken the key yet. Every modal listens on window, and the one that closes may
 * leave the stack before the next listener runs, so the claim is marked on the event itself
 * (preventDefault) for the listeners after it.
 */
export const claimEscape = (
  event: Pick<KeyboardEvent, 'key' | 'defaultPrevented' | 'preventDefault'>,
  id: symbol
): boolean => {
  if (event.key !== 'Escape' || event.defaultPrevented || !isTopModal(id)) return false;
  event.preventDefault();
  return true;
};
