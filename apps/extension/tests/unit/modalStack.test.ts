import { describe, expect, it } from 'vitest';
import { claimEscape, isTopModal, pushModal, removeModal } from '@/ui/hooks/modalStack';

const escape = () => {
  const event = {
    key: 'Escape',
    defaultPrevented: false,
    preventDefault() {
      event.defaultPrevented = true;
    },
  };
  return event;
};

describe('modal stack Escape handling', () => {
  it('lets only the topmost modal take Escape', () => {
    const outer = pushModal();
    const inner = pushModal();
    const event = escape();
    expect(claimEscape(event, outer)).toBe(false);
    expect(claimEscape(event, inner)).toBe(true);
    expect(event.defaultPrevented).toBe(true);
    removeModal(inner);
    removeModal(outer);
  });

  it('does not close the outer modal when the inner one already left the stack', () => {
    // The frame modal closes on Escape and can unregister before the saving dialog's listener runs.
    const outer = pushModal();
    const inner = pushModal();
    const event = escape();
    expect(claimEscape(event, inner)).toBe(true);
    removeModal(inner);
    expect(isTopModal(outer)).toBe(true);
    expect(claimEscape(event, outer)).toBe(false);
    expect(claimEscape(escape(), outer)).toBe(true);
    removeModal(outer);
  });

  it('ignores other keys', () => {
    const id = pushModal();
    const event = { ...escape(), key: 'Enter' };
    expect(claimEscape(event, id)).toBe(false);
    removeModal(id);
  });
});
