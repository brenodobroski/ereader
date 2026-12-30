import type {
  BookMeta,
  Folder,
  FontFamilyKey,
  PageAnimation,
  ReadingMode,
  ReadingProfile,
  ReadingStyle,
  TextAlignOption,
} from '../types';
import {
  deleteBookAssets,
  deleteCoverBlob,
  getCoverEntry,
  getEpubFile,
  saveCoverBlob,
  saveEpubFile,
} from './db';
import { DEFAULT_PROFILES } from './defaults';
import type { ParsedEpubResult } from './epubUtils';
import { supabase } from './supabase';

export const MAX_COVER_SIZE_BYTES = 10 * 1024 * 1024;

export function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

export async function resizeCoverImage(
  file: File,
  maxWidth = 600,
  maxHeight = 900
): Promise<{ blob: Blob; dataUrl: string }> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Selecione uma imagem válida (JPG, PNG ou WebP).');
  }
  if (file.size > MAX_COVER_SIZE_BYTES) {
    throw new Error('A imagem da capa deve ter no máximo 10 MB.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error('Não foi possível ler esta imagem.'));
      element.src = objectUrl;
    });

    const scale = Math.min(
      1,
      maxWidth / Math.max(img.naturalWidth, 1),
      maxHeight / Math.max(img.naturalHeight, 1)
    );
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Não foi possível processar a imagem.');
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) => {
          if (result) resolve(result);
          else reject(new Error('Falha ao gerar imagem da capa.'));
        },
        'image/jpeg',
        0.86
      );
    });

    const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
    return { blob, dataUrl };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

interface ProfileRow {
  id: string;
  user_id: string;
  name: string;
  font_family: string;
  font_size: number;
  line_height: number | string;
  paragraph_spacing: number | string;
  margin_x: number;
  text_align: string;
  bg_color: string;
  text_color: string;
  theme_name: string;
  reading_mode?: string | null;
  page_animation?: string | null;
  updated_at: string;
}

interface BookRow {
  id: string;
  user_id: string;
  folder_id: string | null;
  profile_id: string | null;
  title: string;
  author: string;
  file_name: string;
  file_size: number;
  epub_path: string;
  cover_path: string | null;
  progress: number;
  last_cfi: string | null;
  added_at: string;
  last_opened_at: string | null;
}

interface FolderRow {
  id: string;
  name: string;
  created_at: string;
}

function mapProfile(row: ProfileRow): ReadingProfile {
  const readingMode: ReadingMode =
    row.reading_mode === 'scrolled' ? 'scrolled' : 'paginated';
  const pageAnimation: PageAnimation =
    row.page_animation === 'fade' || row.page_animation === 'none'
      ? row.page_animation
      : 'page';

  return {
    id: row.id,
    name: row.name,
    fontFamily: row.font_family as FontFamilyKey,
    fontSize: Number(row.font_size),
    lineHeight: Number(row.line_height),
    paragraphSpacing: Number(row.paragraph_spacing),
    marginX: Number(row.margin_x),
    textAlign: row.text_align as TextAlignOption,
    bgColor: row.bg_color,
    textColor: row.text_color,
    themeName: row.theme_name,
    readingMode,
    pageAnimation,
    updatedAt: new Date(row.updated_at).getTime(),
  };
}

function mapBook(row: BookRow): BookMeta {
  return {
    id: row.id,
    title: row.title,
    author: row.author,
    fileName: row.file_name,
    fileSize: Number(row.file_size),
    epubPath: row.epub_path,
    coverPath: row.cover_path,
    folderId: row.folder_id,
    progress: Number(row.progress),
    lastCfi: row.last_cfi,
    profileId: row.profile_id,
    addedAt: new Date(row.added_at).getTime(),
    lastOpenedAt: row.last_opened_at ? new Date(row.last_opened_at).getTime() : null,
  };
}

function mapFolder(row: FolderRow): Folder {
  return {
    id: row.id,
    name: row.name,
    createdAt: new Date(row.created_at).getTime(),
  };
}

export interface UserLibraryData {
  displayName: string;
  defaultProfileId: string;
  profiles: ReadingProfile[];
  folders: Folder[];
  books: BookMeta[];
  covers: Record<string, string>;
}

export async function fetchUserData(userId: string): Promise<UserLibraryData> {
  const [settingsRes, profilesRes, foldersRes, booksRes] = await Promise.all([
    supabase
      .from('user_settings')
      .select('display_name, default_profile_id')
      .eq('user_id', userId)
      .maybeSingle(),
    supabase
      .from('reading_profiles')
      .select('*')
      .eq('user_id', userId)
      .order('updated_at', { ascending: true }),
    supabase
      .from('folders')
      .select('id, name, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: true }),
    supabase
      .from('books')
      .select('*')
      .eq('user_id', userId)
      .order('added_at', { ascending: false }),
  ]);

  if (profilesRes.error) throw profilesRes.error;
  if (foldersRes.error) throw foldersRes.error;
  if (booksRes.error) throw booksRes.error;

  let profiles = ((profilesRes.data ?? []) as ProfileRow[]).map(mapProfile);

  // Garante perfis iniciais caso a conta tenha sido criada antes do trigger
  if (profiles.length === 0) {
    const created: ReadingProfile[] = [];
    for (const def of DEFAULT_PROFILES) {
      const p = await createProfileInDb(userId, def.name, {
        fontFamily: def.fontFamily,
        fontSize: def.fontSize,
        lineHeight: def.lineHeight,
        paragraphSpacing: def.paragraphSpacing,
        marginX: def.marginX,
        textAlign: def.textAlign,
        bgColor: def.bgColor,
        textColor: def.textColor,
        themeName: def.themeName,
        readingMode: def.readingMode,
        pageAnimation: def.pageAnimation,
      });
      created.push(p);
    }
    profiles = created;
  }

  const displayName = settingsRes.data?.display_name || 'Leitor';
  const defaultProfileId =
    settingsRes.data?.default_profile_id &&
    profiles.some((p) => p.id === settingsRes.data?.default_profile_id)
      ? settingsRes.data.default_profile_id
      : profiles[0].id;

  if (!settingsRes.data) {
    await supabase.from('user_settings').upsert({
      user_id: userId,
      display_name: displayName,
      default_profile_id: defaultProfileId,
      updated_at: new Date().toISOString(),
    });
  }

  const folders = ((foldersRes.data ?? []) as FolderRow[]).map(mapFolder);
  const books = ((booksRes.data ?? []) as BookRow[]).map(mapBook);

  // Gera URLs assinadas temporárias em lote para as capas privadas
  const covers: Record<string, string> = {};
  const booksWithCover = books.filter(
    (b): b is BookMeta & { coverPath: string } => Boolean(b.coverPath)
  );
  if (booksWithCover.length > 0) {
    const paths = booksWithCover.map((b) => b.coverPath);
    const { data: signedList } = await supabase.storage
      .from('covers')
      .createSignedUrls(paths, 60 * 60);

    if (signedList) {
      const pathToBookId = new Map(booksWithCover.map((b) => [b.coverPath, b.id]));
      for (const item of signedList) {
        if (item.path && item.signedUrl) {
          const bookId = pathToBookId.get(item.path);
          if (bookId) covers[bookId] = item.signedUrl;
        }
      }
    }
  }

  return {
    displayName,
    defaultProfileId,
    profiles,
    folders,
    books,
    covers,
  };
}

export async function updateDisplayNameInDb(userId: string, name: string): Promise<void> {
  const { error } = await supabase.from('user_settings').upsert({
    user_id: userId,
    display_name: name.trim() || 'Leitor',
    updated_at: new Date().toISOString(),
  });
  if (error) throw error;
}

export async function updateDefaultProfileIdInDb(
  userId: string,
  profileId: string
): Promise<void> {
  const { error } = await supabase
    .from('user_settings')
    .update({ default_profile_id: profileId, updated_at: new Date().toISOString() })
    .eq('user_id', userId);
  if (error) throw error;
}

export async function createFolderInDb(userId: string, name: string): Promise<Folder> {
  const { data, error } = await supabase
    .from('folders')
    .insert({ user_id: userId, name })
    .select('id, name, created_at')
    .single();
  if (error) throw error;
  return mapFolder(data as FolderRow);
}

export async function deleteFolderInDb(userId: string, folderId: string): Promise<void> {
  const { error } = await supabase
    .from('folders')
    .delete()
    .eq('id', folderId)
    .eq('user_id', userId);
  if (error) throw error;
}

export async function createProfileInDb(
  userId: string,
  name: string,
  style: ReadingStyle
): Promise<ReadingProfile> {
  const { data, error } = await supabase
    .from('reading_profiles')
    .insert({
      user_id: userId,
      name,
      font_family: style.fontFamily,
      font_size: style.fontSize,
      line_height: style.lineHeight,
      paragraph_spacing: style.paragraphSpacing,
      margin_x: style.marginX,
      text_align: style.textAlign,
      bg_color: style.bgColor,
      text_color: style.textColor,
      theme_name: style.themeName,
      reading_mode: style.readingMode,
      page_animation: style.pageAnimation,
      updated_at: new Date().toISOString(),
    })
    .select('*')
    .single();
  if (error) throw error;
  return mapProfile(data as ProfileRow);
}

export async function updateProfileInDb(
  userId: string,
  profileId: string,
  name: string,
  style: ReadingStyle
): Promise<ReadingProfile> {
  const { data, error } = await supabase
    .from('reading_profiles')
    .update({
      name,
      font_family: style.fontFamily,
      font_size: style.fontSize,
      line_height: style.lineHeight,
      paragraph_spacing: style.paragraphSpacing,
      margin_x: style.marginX,
      text_align: style.textAlign,
      bg_color: style.bgColor,
      text_color: style.textColor,
      theme_name: style.themeName,
      reading_mode: style.readingMode,
      page_animation: style.pageAnimation,
      updated_at: new Date().toISOString(),
    })
    .eq('id', profileId)
    .eq('user_id', userId)
    .select('*')
    .single();
  if (error) throw error;
  return mapProfile(data as ProfileRow);
}

export async function deleteProfileInDb(userId: string, profileId: string): Promise<void> {
  const { error } = await supabase
    .from('reading_profiles')
    .delete()
    .eq('id', profileId)
    .eq('user_id', userId);
  if (error) throw error;
}

export async function uploadBookToCloud(
  userId: string,
  file: File,
  parsed: ParsedEpubResult,
  folderId: string | null,
  customCoverFile?: File | null
): Promise<{ book: BookMeta; coverUrl: string | null }> {
  const bookId = generateId();
  const epubPath = `${userId}/${bookId}.epub`;

  let coverBlob: Blob | null = parsed.coverBlob;
  let coverDataUrl: string | null = parsed.coverDataUrl;

  if (customCoverFile) {
    const processed = await resizeCoverImage(customCoverFile);
    coverBlob = processed.blob;
    coverDataUrl = processed.dataUrl;
  }

  const coverPath = coverBlob ? `${userId}/${bookId}-${Date.now()}.jpg` : null;

  const { error: epubUploadError } = await supabase.storage
    .from('epubs')
    .upload(epubPath, new Blob([parsed.buffer], { type: 'application/epub+zip' }), {
      contentType: 'application/epub+zip',
      upsert: false,
    });
  if (epubUploadError) throw epubUploadError;

  if (coverPath && coverBlob) {
    const { error: coverUploadError } = await supabase.storage
      .from('covers')
      .upload(coverPath, coverBlob, {
        contentType: coverBlob.type || 'image/jpeg',
        upsert: false,
      });
    if (coverUploadError) {
      await supabase.storage.from('epubs').remove([epubPath]);
      throw coverUploadError;
    }
  }

  const { data, error: dbError } = await supabase
    .from('books')
    .insert({
      id: bookId,
      user_id: userId,
      folder_id: folderId,
      profile_id: null,
      title: parsed.title,
      author: parsed.author,
      file_name: file.name,
      file_size: file.size,
      epub_path: epubPath,
      cover_path: coverPath,
      progress: 0,
      last_cfi: null,
      added_at: new Date().toISOString(),
      last_opened_at: null,
    })
    .select('*')
    .single();

  if (dbError) {
    const removals = [supabase.storage.from('epubs').remove([epubPath])];
    if (coverPath) removals.push(supabase.storage.from('covers').remove([coverPath]));
    await Promise.all(removals);
    throw dbError;
  }

  // Salva EPUB e capa no cache local para abertura e leitura offline imediatas
  await saveEpubFile(bookId, parsed.buffer).catch(() => {});
  if (coverBlob) {
    await saveCoverBlob(bookId, coverBlob, coverPath).catch(() => {});
  }

  return {
    book: mapBook(data as BookRow),
    coverUrl: coverDataUrl,
  };
}

export async function updateBookCoverInCloud(
  userId: string,
  book: BookMeta,
  imageFile: File
): Promise<{ book: BookMeta; coverUrl: string }> {
  const { blob, dataUrl } = await resizeCoverImage(imageFile);
  const newCoverPath = `${userId}/${book.id}-${Date.now()}.jpg`;
  const oldCoverPath = book.coverPath;

  const { error: uploadError } = await supabase.storage
    .from('covers')
    .upload(newCoverPath, blob, {
      contentType: 'image/jpeg',
      upsert: false,
    });
  if (uploadError) throw uploadError;

  const { data, error: dbError } = await supabase
    .from('books')
    .update({ cover_path: newCoverPath })
    .eq('id', book.id)
    .eq('user_id', userId)
    .select('*')
    .single();

  if (dbError) {
    await supabase.storage.from('covers').remove([newCoverPath]).catch(() => {});
    throw dbError;
  }

  if (oldCoverPath && oldCoverPath !== newCoverPath) {
    await supabase.storage.from('covers').remove([oldCoverPath]).catch(() => {});
  }

  await saveCoverBlob(book.id, blob, newCoverPath).catch(() => {});

  return {
    book: mapBook(data as BookRow),
    coverUrl: dataUrl,
  };
}

export async function removeBookCoverInCloud(
  userId: string,
  book: BookMeta
): Promise<BookMeta> {
  const oldCoverPath = book.coverPath;

  const { data, error: dbError } = await supabase
    .from('books')
    .update({ cover_path: null })
    .eq('id', book.id)
    .eq('user_id', userId)
    .select('*')
    .single();

  if (dbError) throw dbError;

  if (oldCoverPath) {
    await supabase.storage.from('covers').remove([oldCoverPath]).catch(() => {});
  }
  await deleteCoverBlob(book.id).catch(() => {});

  return mapBook(data as BookRow);
}

export async function downloadBookForOffline(
  book: BookMeta
): Promise<{ coverBlob: Blob | null }> {
  const existingEpub = await getEpubFile(book.id);
  if (!existingEpub) {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      throw new Error('OFFLINE_NOT_DOWNLOADED');
    }
    const { data, error } = await supabase.storage
      .from('epubs')
      .download(book.epubPath);
    if (error || !data) throw error ?? new Error('EPUB não encontrado na nuvem.');
    const buffer = await data.arrayBuffer();
    await saveEpubFile(book.id, buffer);
  }

  let coverBlob: Blob | null = null;
  if (book.coverPath) {
    const cachedCover = await getCoverEntry(book.id);
    if (cachedCover && cachedCover.coverPath === book.coverPath) {
      coverBlob = cachedCover.blob;
    } else if (typeof navigator === 'undefined' || navigator.onLine) {
      try {
        const { data: coverData, error: coverError } = await supabase.storage
          .from('covers')
          .download(book.coverPath);
        if (!coverError && coverData) {
          coverBlob = coverData;
          await saveCoverBlob(book.id, coverData, book.coverPath);
        }
      } catch {
        // Se a capa falhar, mantém o livro disponível offline normalmente
      }
    }
  }

  return { coverBlob };
}

export async function removeBookFromOffline(bookId: string): Promise<void> {
  await deleteBookAssets(bookId);
}

export async function downloadEpubWithCache(book: BookMeta): Promise<ArrayBuffer> {
  const cached = await getEpubFile(book.id);
  if (cached) return cached;

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error('OFFLINE_NOT_DOWNLOADED');
  }

  const { data, error } = await supabase.storage
    .from('epubs')
    .download(book.epubPath);
  if (error || !data) throw error ?? new Error('EPUB não encontrado na nuvem.');

  const buffer = await data.arrayBuffer();
  await saveEpubFile(book.id, buffer).catch(() => {});
  return buffer;
}

export async function updateBookProgressInDb(
  userId: string,
  bookId: string,
  progress: number,
  lastCfi: string
): Promise<void> {
  const { error } = await supabase
    .from('books')
    .update({
      progress,
      last_cfi: lastCfi,
      last_opened_at: new Date().toISOString(),
    })
    .eq('id', bookId)
    .eq('user_id', userId);
  if (error) throw error;
}

export async function updateBookLastOpenedInDb(
  userId: string,
  bookId: string
): Promise<void> {
  await supabase
    .from('books')
    .update({ last_opened_at: new Date().toISOString() })
    .eq('id', bookId)
    .eq('user_id', userId);
}

export async function moveBookInDb(
  userId: string,
  bookId: string,
  folderId: string | null
): Promise<void> {
  const { error } = await supabase
    .from('books')
    .update({ folder_id: folderId })
    .eq('id', bookId)
    .eq('user_id', userId);
  if (error) throw error;
}

export async function setBookProfileInDb(
  userId: string,
  bookId: string,
  profileId: string
): Promise<void> {
  const { error } = await supabase
    .from('books')
    .update({ profile_id: profileId })
    .eq('id', bookId)
    .eq('user_id', userId);
  if (error) throw error;
}

export async function applyProfileToAllBooksInDb(
  userId: string,
  profileId: string
): Promise<void> {
  await Promise.all([
    updateDefaultProfileIdInDb(userId, profileId),
    supabase
      .from('books')
      .update({ profile_id: profileId })
      .eq('user_id', userId),
  ]);
}

export async function deleteBookFromCloud(
  userId: string,
  book: BookMeta
): Promise<void> {
  const { error } = await supabase
    .from('books')
    .delete()
    .eq('id', book.id)
    .eq('user_id', userId);
  if (error) throw error;

  const removals = [supabase.storage.from('epubs').remove([book.epubPath])];
  if (book.coverPath) {
    removals.push(supabase.storage.from('covers').remove([book.coverPath]));
  }
  await Promise.all([...removals, deleteBookAssets(book.id)]);
}