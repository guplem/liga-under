import { expect, test } from 'vitest';
import { CONFIG_ROWS } from '../../../shared/tabs.ts';
import { SETTING_KEYS, settingText } from './settingsTexts.ts';

test('every setting of the panel has its name and its explanation in Catalan', () => {
  const untranslated = CONFIG_ROWS.filter((row) => SETTING_KEYS.includes(row.key)).filter((row) => {
    const { label, note } = settingText(row, 'ca');
    return !label || (row.note !== '' && (!note || (note === row.note && !row.key.startsWith('open_')))) || (label === row.label && row.key !== 'instagram');
  });
  expect(untranslated.map((row) => row.key)).toEqual([]);
});
