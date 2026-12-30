export type PageRoute = 'home' | 'library' | 'settings';

export type FontFamilyKey = 'literata' | 'merriweather' | 'inter' | 'mono';

export type TextAlignOption = 'left' | 'justify';

export type ReadingMode = 'paginated' | 'scrolled';

export type PageAnimation = 'page' | 'fade' | 'none';

export interface ReadingStyle {
  fontFamily: FontFamilyKey;
  fontSize: number; // em px (13 - 28)
  lineHeight: number; // 1.2 - 2.2
  paragraphSpacing: number; // em (0.4 - 1.8)
  marginX: number; // px (12 - 48)
  textAlign: TextAlignOption;
  bgColor: string;
  textColor: string;
  themeName: string;
  readingMode: ReadingMode;
  pageAnimation: PageAnimation;
}

export interface ReadingProfile extends ReadingStyle {
  id: string;
  name: string;
  updatedAt: number;
}

export interface Folder {
  id: string;
  name: string;
  createdAt: number;
}

export interface BookMeta {
  id: string;
  title: string;
  author: string;
  fileName: string;
  fileSize: number;
  epubPath: string;
  coverPath: string | null;
  folderId: string | null;
  progress: number; // 0 a 100
  lastCfi: string | null;
  profileId: string | null;
  addedAt: number;
  lastOpenedAt: number | null;
}

export interface ReaderThemePreset {
  id: string;
  label: string;
  bgColor: string;
  textColor: string;
}