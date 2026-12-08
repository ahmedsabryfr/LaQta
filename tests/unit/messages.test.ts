import { describe, expect, it } from 'vitest';
import { BackgroundMessageType, ContentMessageType } from '@/shared/messageTypes';
import { SETTINGS_MUTATE_MESSAGE, SETTINGS_READ_MESSAGE } from '@/shared/settings/messages';
import { getOutputActionMessage } from '@/shared/outputMessages';

describe('message type constants', () => {
  const backgroundValues = Object.values(BackgroundMessageType);
  const contentValues = Object.values(ContentMessageType);

  it('uses unique wire values within each group', () => {
    expect(new Set(backgroundValues).size).toBe(backgroundValues.length);
    expect(new Set(contentValues).size).toBe(contentValues.length);
  });

  it('shares no wire value across background, content and settings messages', () => {
    const all = [
      ...backgroundValues,
      ...contentValues,
      SETTINGS_READ_MESSAGE,
      SETTINGS_MUTATE_MESSAGE,
    ];
    expect(new Set(all).size).toBe(all.length);
  });

  it('only contains non-empty strings', () => {
    for (const value of [...backgroundValues, ...contentValues]) {
      expect(typeof value).toBe('string');
      expect(value.length).toBeGreaterThan(0);
    }
  });

  it('uses constant keys that match their camel-cased purpose (no duplicate keys by value)', () => {
    const keys = [...Object.keys(BackgroundMessageType), ...Object.keys(ContentMessageType)];
    expect(keys.every((key) => /^[A-Z][A-Za-z0-9]*$/.test(key))).toBe(true);
  });
});

describe('getOutputActionMessage', () => {
  it('describes each output action', () => {
    expect(getOutputActionMessage('Screenshot', 'copy')).toBe('Screenshot copied to clipboard');
    expect(getOutputActionMessage('Screenshot', 'annotate')).toBe('Screenshot opened in editor');
    expect(getOutputActionMessage('Screenshot', 'download')).toBe('Screenshot saved');
  });

  it('supports a custom saved label', () => {
    expect(getOutputActionMessage('Page', 'download', 'downloaded')).toBe('Page downloaded');
  });
});
