import { describe, expect, it } from 'vitest';
import { loadMessages, mergeMessages } from './messages';

describe('message loading', () => {
  it('merges nested fallback messages without replacing the whole namespace', () => {
    expect(mergeMessages({ shell: { title: 'Fallback', nav: 'Back' }, state: 'ok' }, { shell: { title: 'Localized' } })).toEqual({ shell: { title: 'Localized', nav: 'Back' }, state: 'ok' });
  });

  it('loads Japanese messages and shared page states', async () => {
    const messages = await loadMessages('ja-JP', ['common', 'runtime']);
    expect(messages).toMatchObject({ runtime: { title: 'ランタイム診断' }, states: { loadingTitle: 'ページを読み込んでいます' } });
  });
});

it.each(['zh-CN', 'en-US', 'ja-JP'] as const)('loads localized workbench labels in %s', async locale => {
  const messages = await loadMessages(locale, ['workbench']);
  expect(messages.workbench).toMatchObject({ feature: { overview: expect.any(String), live: expect.any(String) } });
});

it.each(['zh-CN', 'en-US', 'ja-JP'] as const)('loads the complete Admin dictionary in %s', async locale => {
  const { admin } = await import(`../locales/${locale}/admin.json`);
  const reference = (await import('../locales/en-US/admin.json')).admin;
  expect(Object.keys(admin).sort()).toEqual(Object.keys(reference).sort());
  expect(await loadMessages(locale, ['common', 'admin'])).toMatchObject({ admin });
});
