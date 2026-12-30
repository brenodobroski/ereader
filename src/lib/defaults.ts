import type { FontFamilyKey, ReaderThemePreset, ReadingProfile } from '../types';

export const PALETTE = {
  bg: '#F8F2EA',
  cream: '#F0E8DE',
  ink: '#1B2127',
  light: '#ACAFB2',
  mid: '#808590',
  mint: '#9BC0B4',
  muted: '#686D77',
  navy: '#303643',
  pale: '#D8D9DA',
  red: '#EE2824',
  redDeep: '#B42318',
  redTint: '#FDEDEC',
  slate: '#555C6A',
  white: '#FFFFFF',
} as const;

export const FONT_OPTIONS: {
  key: FontFamilyKey;
  label: string;
  sample: string;
  css: string;
}[] = [
  {
    key: 'literata',
    label: 'Literata',
    sample: 'Aa',
    css: "'Literata', Georgia, serif",
  },
  {
    key: 'merriweather',
    label: 'Clássica',
    sample: 'Aa',
    css: "'Merriweather', Georgia, serif",
  },
  {
    key: 'inter',
    label: 'Sans',
    sample: 'Aa',
    css: "'Inter', system-ui, sans-serif",
  },
  {
    key: 'mono',
    label: 'Mono',
    sample: 'Aa',
    css: "'JetBrains Mono', ui-monospace, monospace",
  },
];

export const getFontCss = (key: FontFamilyKey): string =>
  FONT_OPTIONS.find((f) => f.key === key)?.css ?? FONT_OPTIONS[0].css;

export const READER_THEMES: ReaderThemePreset[] = [
  { id: 'papel', label: 'Papel', bgColor: PALETTE.bg, textColor: PALETTE.ink },
  { id: 'creme', label: 'Creme', bgColor: PALETTE.cream, textColor: PALETTE.ink },
  { id: 'branco', label: 'Branco', bgColor: PALETTE.white, textColor: PALETTE.ink },
  { id: 'ardosia', label: 'Ardósia', bgColor: PALETTE.navy, textColor: PALETTE.bg },
  { id: 'noite', label: 'Noite', bgColor: PALETTE.ink, textColor: PALETTE.cream },
];

export const DEFAULT_PROFILES: ReadingProfile[] = [
  {
    id: 'profile-papel',
    name: 'Papel Diário',
    fontFamily: 'literata',
    fontSize: 18,
    lineHeight: 1.65,
    paragraphSpacing: 0.9,
    marginX: 20,
    textAlign: 'left',
    bgColor: PALETTE.bg,
    textColor: PALETTE.ink,
    themeName: 'Papel',
    readingMode: 'paginated',
    pageAnimation: 'page',
    updatedAt: Date.now(),
  },
  {
    id: 'profile-noite',
    name: 'Leitura Noturna',
    fontFamily: 'inter',
    fontSize: 17,
    lineHeight: 1.75,
    paragraphSpacing: 1.0,
    marginX: 22,
    textAlign: 'left',
    bgColor: PALETTE.ink,
    textColor: PALETTE.cream,
    themeName: 'Noite',
    readingMode: 'paginated',
    pageAnimation: 'page',
    updatedAt: Date.now(),
  },
];

export const COVER_FALLBACK_COLORS = [
  PALETTE.navy,
  PALETTE.slate,
  PALETTE.ink,
  PALETTE.redDeep,
];

export const GOOGLE_FONTS_HREF =
  'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&family=Literata:ital,opsz,wght@0,7..72,400;0,7..72,600;1,7..72,400&family=Merriweather:ital,wght@0,400;0,700;1,400&display=swap';