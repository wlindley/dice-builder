import type { BundledFontMeta } from './types';

export const BUNDLED_FONTS: readonly BundledFontMeta[] = Object.freeze([
  {
    id: 'open-sans-bold',
    displayName: 'Open Sans Bold',
    fileName: 'OpenSans-Bold.ttf',
    license: 'Apache-2.0',
    category: 'sans',
  },
  {
    id: 'open-sans-regular',
    displayName: 'Open Sans Regular',
    fileName: 'OpenSans-Regular.ttf',
    license: 'Apache-2.0',
    category: 'sans',
  },
  {
    id: 'open-sans-extrabold',
    displayName: 'Open Sans ExtraBold',
    fileName: 'OpenSans-ExtraBold.ttf',
    license: 'Apache-2.0',
    category: 'sans',
  },
  {
    id: 'david-libre',
    displayName: 'David Libre',
    fileName: 'DavidLibre-Regular.ttf',
    license: 'SIL-OFL-1.1',
    category: 'serif',
  },
  {
    id: 'eagle-lake',
    displayName: 'Eagle Lake',
    fileName: 'EagleLake-Regular.ttf',
    license: 'SIL-OFL-1.1',
    category: 'fantasy',
  },
  {
    id: 'emilys-candy',
    displayName: 'Emilys Candy',
    fileName: 'EmilysCandy-Regular.ttf',
    license: 'SIL-OFL-1.1',
    category: 'display',
  },
  {
    id: 'festive',
    displayName: 'Festive',
    fileName: 'Festive-Regular.ttf',
    license: 'SIL-OFL-1.1',
    category: 'display',
  },
  {
    id: 'macondo',
    displayName: 'Macondo',
    fileName: 'Macondo-Regular.ttf',
    license: 'SIL-OFL-1.1',
    category: 'fantasy',
  },
  {
    id: 'macondo-swash',
    displayName: 'Macondo Swash Caps',
    fileName: 'MacondoSwashCaps-Regular.ttf',
    license: 'SIL-OFL-1.1',
    category: 'fantasy',
  },
  {
    id: 'milonga',
    displayName: 'Milonga',
    fileName: 'Milonga-Regular.ttf',
    license: 'SIL-OFL-1.1',
    category: 'display',
  },
  {
    id: 'mystery-quest',
    displayName: 'Mystery Quest',
    fileName: 'MysteryQuest-Regular.ttf',
    license: 'SIL-OFL-1.1',
    category: 'fantasy',
  },
  {
    id: 'pirata-one',
    displayName: 'Pirata One',
    fileName: 'PirataOne-Regular.ttf',
    license: 'SIL-OFL-1.1',
    category: 'fantasy',
  },
  {
    id: 'quintessential',
    displayName: 'Quintessential',
    fileName: 'Quintessential-Regular.ttf',
    license: 'SIL-OFL-1.1',
    category: 'serif',
  },
  {
    id: 'redressed',
    displayName: 'Redressed',
    fileName: 'Redressed-Regular.ttf',
    license: 'Apache-2.0',
    category: 'display',
  },
  {
    id: 'sevillana',
    displayName: 'Sevillana',
    fileName: 'Sevillana-Regular.ttf',
    license: 'SIL-OFL-1.1',
    category: 'display',
  },
  {
    id: 'sofia',
    displayName: 'Sofia',
    fileName: 'Sofia-Regular.ttf',
    license: 'SIL-OFL-1.1',
    category: 'display',
  },
  {
    id: 'unifraktur-cook',
    displayName: 'UnifrakturCook Bold',
    fileName: 'UnifrakturCook-Bold.ttf',
    license: 'SIL-OFL-1.1',
    category: 'fantasy',
  },
]);

export function findBundledFont(id: string): BundledFontMeta {
  const found = BUNDLED_FONTS.find((font) => font.id === id);
  if (!found) {
    throw new Error(`Unknown bundled font id: "${id}"`);
  }
  return found;
}
