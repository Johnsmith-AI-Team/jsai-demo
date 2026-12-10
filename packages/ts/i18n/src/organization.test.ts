import { describe, expect, it } from 'vitest';
import { loadMessages } from './messages';

const locales = ['zh-CN', 'en-US', 'ja-JP'] as const;
const requiredStates = ['active', 'disabled', 'pending', 'sendFailed', 'completed', 'cancelled', 'invalidated', 'expired', 'unknown'] as const;
const requiredErrors = [
  'accessDenied',
  'notFound',
  'selectionConflict',
  'lastOwner',
  'invitationExpired',
  'invitationRevoked',
  'invitationRecipientMismatch',
  'invitationSendFailed',
  'operationUnavailable',
  'idempotencyConflict',
] as const;

describe.each(locales)('organization messages in %s', locale => {
  it('provides the same roles, states and non-sensitive errors in all three languages', async () => {
    const { organization } = await import(`../locales/${locale}/organization.json`);
    const dictionary = organization as {
      roles: Record<string, string>;
      states: Record<string, string>;
      errors: Record<string, string>;
    };
    expect(dictionary.roles).toEqual({ owner: expect.any(String), member: expect.any(String) });
    expect(Object.keys(dictionary.states).sort()).toEqual([...requiredStates].sort());
    expect(Object.keys(dictionary.errors).sort()).toEqual([...requiredErrors].sort());

    for (const value of [...Object.values(dictionary.states), ...Object.values(dictionary.errors)]) {
      expect(typeof value).toBe('string');
      expect(value.trim().length).toBeGreaterThan(0);
    }
  });

  it('is registered with the shared message loader', async () => {
    const messages = await loadMessages(locale, ['organization']);
    expect(messages.organization).toMatchObject({ title: expect.any(String), roles: { owner: expect.any(String) } });
  });
});
