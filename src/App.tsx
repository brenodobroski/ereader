import { useCallback, useEffect, useRef, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import type { Session } from '@supabase/supabase-js';
import { WifiOff } from 'lucide-react';
import { BottomNav } from './components/BottomNav';
import { LoadingScreen } from './components/LoadingScreen';
import { useInstallPrompt } from './hooks/useInstallPrompt';
import {
  applyProfileToAllBooksInDb,
  createFolderInDb,
  createProfileInDb,
  deleteBookFromCloud,
  deleteFolderInDb,
  deleteProfileInDb,
  downloadBookForOffline,
  fetchUserData,
  moveBookInDb,
  removeBookCoverInCloud,
  removeBookFromOffline,
  setBookProfileInDb,
  updateBookCoverInCloud,
  updateBookLastOpenedInDb,
  updateBookProgressInDb,
  updateDefaultProfileIdInDb,
  updateDisplayNameInDb,
  updateProfileInDb,
  uploadBookToCloud,
} from './lib/api';
import {
  clearAllCache,
  getAllCachedCovers,
  getAllOfflineBookIds,
  getLibrarySnapshot,
  getPendingProgressMap,
  saveLibrarySnapshot,
  savePendingProgressMap,
  type PendingProgressMap,
} from './lib/db';
import { parseEpubFile } from './lib/epubUtils';
import { supabase } from './lib/supabase';
import { AuthPage } from './pages/AuthPage';
import { HomePage } from './pages/HomePage';
import { LibraryPage } from './pages/LibraryPage';
import { ReaderPage } from './pages/ReaderPage';
import { SettingsPage } from './pages/SettingsPage';
import type { BookMeta, Folder, PageRoute, ReadingProfile, ReadingStyle } from './types';

function applyPendingProgress(
  books: BookMeta[],
  pending: PendingProgressMap
): BookMeta[] {
  return books.map((book) => {
    const entry = pending[book.id];
    if (!entry) return book;
    if (book.lastOpenedAt && book.lastOpenedAt > entry.updatedAt) return book;
    return {
      ...book,
      progress: entry.progress,
      lastCfi: entry.cfi,
      lastOpenedAt: entry.updatedAt,
    };
  });
}

export default function App() {
  const installState = useInstallPrompt();

  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [dataLoading, setDataLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [activePage, setActivePage] = useState<PageRoute>('home');
  const [libraryFolderId, setLibraryFolderId] = useState<string | null>(null);
  const [userName, setUserName] = useState<string>('Leitor');
  const [books, setBooks] = useState<BookMeta[]>([]);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [profiles, setProfiles] = useState<ReadingProfile[]>([]);
  const [defaultProfileId, setDefaultProfileId] = useState<string>('');
  const [covers, setCovers] = useState<Record<string, string>>({});
  const [offlineBookIds, setOfflineBookIds] = useState<Set<string>>(() => new Set());
  const [downloadingBookIds, setDownloadingBookIds] = useState<Set<string>>(
    () => new Set()
  );
  const [updatingCoverBookIds, setUpdatingCoverBookIds] = useState<Set<string>>(
    () => new Set()
  );
  const [openBookId, setOpenBookId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const dataLoadedForUserRef = useRef<string | null>(null);
  const blobCoverUrlsRef = useRef(new Map<string, string>());
  const progressTimerRef = useRef<number | null>(null);
  const pendingProgressRef = useRef<PendingProgressMap>({});
  const userIdRef = useRef<string | null>(null);

  // Refs sincronizados para o listener nativo do botão Voltar do Android
  const activePageRef = useRef<PageRoute>(activePage);
  const libraryFolderIdRef = useRef<string | null>(libraryFolderId);
  const sessionRef = useRef<Session | null>(session);
  const lastBackPressRef = useRef<number>(0);

  activePageRef.current = activePage;
  libraryFolderIdRef.current = libraryFolderId;
  sessionRef.current = session;

  const notify = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((curr) => (curr === message ? null : curr));
    }, 2800);
  }, []);

  // Intercepta o botão/gesto Voltar do Android para navegar dentro do app
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    let active = true;
    let handle: { remove: () => Promise<void> } | null = null;

    void CapApp.addListener('backButton', () => {
      const backEvent = new CustomEvent('estante:back', { cancelable: true });
      window.dispatchEvent(backEvent);
      if (backEvent.defaultPrevented) return;

      if (sessionRef.current) {
        if (
          activePageRef.current === 'library' &&
          libraryFolderIdRef.current !== null
        ) {
          setLibraryFolderId(null);
          return;
        }
        if (activePageRef.current !== 'home') {
          setActivePage('home');
          return;
        }
      }

      const now = Date.now();
      if (now - lastBackPressRef.current < 2000) {
        void CapApp.exitApp();
      } else {
        lastBackPressRef.current = now;
        notify('Toque em voltar novamente para sair');
      }
    }).then((listener) => {
      if (!active) {
        void listener.remove();
      } else {
        handle = listener;
      }
    });

    return () => {
      active = false;
      if (handle) {
        void handle.remove();
      }
    };
  }, [notify]);

  const revokeBlobCover = useCallback((bookId: string) => {
    const existing = blobCoverUrlsRef.current.get(bookId);
    if (existing) {
      URL.revokeObjectURL(existing);
      blobCoverUrlsRef.current.delete(bookId);
    }
  }, []);

  const revokeAllBlobCovers = useCallback(() => {
    blobCoverUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    blobCoverUrlsRef.current.clear();
  }, []);

  const refreshOfflineIds = useCallback(async () => {
    try {
      const ids = await getAllOfflineBookIds();
      setOfflineBookIds(new Set(ids));
    } catch {
      // ignora
    }
  }, []);

  // Limpeza de URLs blob ao desmontar
  useEffect(() => {
    return () => {
      revokeAllBlobCovers();
    };
  }, [revokeAllBlobCovers]);

  // Monitora conexão com a internet
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Ouve mudanças de autenticação de forma síncrona (evita deadlocks)
  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setAuthReady(true);
    });

    return () => subscription.unsubscribe();
  }, []);

  const userId = session?.user?.id ?? null;
  userIdRef.current = userId;

  const flushPendingProgress = useCallback(async (targetUserId?: string | null) => {
    if (progressTimerRef.current !== null) {
      window.clearTimeout(progressTimerRef.current);
      progressTimerRef.current = null;
    }

    const uid = targetUserId ?? userIdRef.current;
    if (!uid) return;

    const stored = await getPendingProgressMap(uid).catch(() => ({}));
    const merged: PendingProgressMap = { ...stored, ...pendingProgressRef.current };
    const entries = Object.entries(merged);
    if (entries.length === 0) return;

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      pendingProgressRef.current = merged;
      await savePendingProgressMap(uid, merged).catch(() => {});
      return;
    }

    const remaining: PendingProgressMap = {};
    for (const [bookId, entry] of entries) {
      try {
        await updateBookProgressInDb(uid, bookId, entry.progress, entry.cfi);
      } catch {
        remaining[bookId] = entry;
      }
    }

    pendingProgressRef.current = remaining;
    await savePendingProgressMap(uid, remaining).catch(() => {});
  }, []);

  const loadLibrary = useCallback(
    async (uid: string, silent = false) => {
      if (!silent) {
        setDataLoading(true);
        setLoadError(null);
      }

      const hydrateFromOfflineSnapshot = async (showOfflineToast: boolean) => {
        const [snapshot, cachedCovers, offlineIds, pendingMap] = await Promise.all([
          getLibrarySnapshot(uid),
          getAllCachedCovers(),
          getAllOfflineBookIds(),
          getPendingProgressMap(uid),
        ]);

        setOfflineBookIds(new Set(offlineIds));
        pendingProgressRef.current = { ...pendingMap, ...pendingProgressRef.current };

        if (!snapshot) {
          if (!silent) {
            setLoadError(
              'Você está offline e ainda não há dados salvos neste dispositivo. Conecte-se uma vez para sincronizar sua estante.'
            );
          }
          return false;
        }

        const coverUrls: Record<string, string> = {};
        revokeAllBlobCovers();
        for (const [bookId, entry] of Object.entries(cachedCovers)) {
          const url = URL.createObjectURL(entry.blob);
          blobCoverUrlsRef.current.set(bookId, url);
          coverUrls[bookId] = url;
        }

        dataLoadedForUserRef.current = uid;
        setUserName(snapshot.displayName);
        setProfiles(snapshot.profiles);
        setDefaultProfileId(snapshot.defaultProfileId);
        setFolders(snapshot.folders);
        setBooks(applyPendingProgress(snapshot.books, pendingProgressRef.current));
        setCovers(coverUrls);
        setLoadError(null);

        if (showOfflineToast) {
          notify('Modo offline: exibindo seus livros salvos.');
        }
        return true;
      };

      try {
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          await hydrateFromOfflineSnapshot(!silent);
          return;
        }

        await flushPendingProgress(uid);
        const [data, offlineIds, cachedCovers] = await Promise.all([
          fetchUserData(uid),
          getAllOfflineBookIds(),
          getAllCachedCovers(),
        ]);

        if (userIdRef.current !== uid) return;

        // Mantém fallback local de capa caso alguma URL assinada não venha
        const nextCovers: Record<string, string> = { ...data.covers };
        for (const book of data.books) {
          if (!nextCovers[book.id] && book.coverPath && cachedCovers[book.id]) {
            revokeBlobCover(book.id);
            const url = URL.createObjectURL(cachedCovers[book.id].blob);
            blobCoverUrlsRef.current.set(book.id, url);
            nextCovers[book.id] = url;
          } else if (data.covers[book.id]) {
            revokeBlobCover(book.id);
          }
        }

        const mergedBooks = applyPendingProgress(data.books, pendingProgressRef.current);

        dataLoadedForUserRef.current = uid;
        setUserName(data.displayName);
        setProfiles(data.profiles);
        setDefaultProfileId(data.defaultProfileId);
        setFolders(data.folders);
        setBooks(mergedBooks);
        setCovers(nextCovers);
        setOfflineBookIds(new Set(offlineIds));
        setLoadError(null);
      } catch {
        if (userIdRef.current !== uid) return;
        const loaded = await hydrateFromOfflineSnapshot(!silent);
        if (!loaded && !silent) {
          notify('Erro ao carregar sua estante.');
        }
      } finally {
        if (!silent && userIdRef.current === uid) {
          setDataLoading(false);
        }
      }
    },
    [flushPendingProgress, notify, revokeAllBlobCovers, revokeBlobCover]
  );

  // Carrega dados isolados da conta do usuário
  useEffect(() => {
    if (!userId) {
      dataLoadedForUserRef.current = null;
      pendingProgressRef.current = {};
      revokeAllBlobCovers();
      setBooks([]);
      setFolders([]);
      setProfiles([]);
      setCovers({});
      setOfflineBookIds(new Set());
      setLibraryFolderId(null);
      setOpenBookId(null);
      setActivePage('home');
      setLoadError(null);
      setDataLoading(false);
      return;
    }

    void loadLibrary(userId, false);
  }, [userId, loadLibrary, revokeAllBlobCovers]);

  // Quando a conexão voltar, sincroniza progresso pendente e atualiza capas/dados
  useEffect(() => {
    if (!isOnline || !userId || dataLoadedForUserRef.current !== userId) return;
    void loadLibrary(userId, true);
  }, [isOnline, userId, loadLibrary]);

  // Mantém o snapshot offline da biblioteca sempre atualizado no IndexedDB
  useEffect(() => {
    if (!userId || dataLoadedForUserRef.current !== userId || profiles.length === 0) {
      return;
    }
    void saveLibrarySnapshot(userId, {
      displayName: userName,
      defaultProfileId,
      profiles,
      folders,
      books,
      savedAt: Date.now(),
    }).catch(() => {});
  }, [userId, userName, defaultProfileId, profiles, folders, books]);

  const requireOnline = useCallback((): boolean => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      notify('Você está offline. Conecte-se à internet para fazer alterações.');
      return false;
    }
    return true;
  }, [notify]);

  const handleSignOut = async () => {
    await flushPendingProgress();
    revokeAllBlobCovers();
    await clearAllCache().catch(() => {});
    await supabase.auth.signOut();
  };

  const handleChangeUserName = async (name: string) => {
    if (!userId || !requireOnline()) return;
    const prev = userName;
    setUserName(name);
    try {
      await updateDisplayNameInDb(userId, name);
    } catch {
      setUserName(prev);
      notify('Não foi possível salvar seu nome.');
    }
  };

  const handleImportBook = async (
    file: File,
    folderId: string | null,
    customCoverFile?: File | null
  ) => {
    if (!userId) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      notify('Você está offline. Conecte-se à internet para importar livros.');
      throw new Error('OFFLINE');
    }

    const parsed = await parseEpubFile(file);
    const { book, coverUrl } = await uploadBookToCloud(
      userId,
      file,
      parsed,
      folderId,
      customCoverFile
    );

    setBooks((prev) => [book, ...prev]);
    setOfflineBookIds((prev) => {
      const next = new Set(prev);
      next.add(book.id);
      return next;
    });
    if (coverUrl) {
      revokeBlobCover(book.id);
      setCovers((prev) => ({ ...prev, [book.id]: coverUrl }));
    }
    notify(`"${book.title}" salvo e disponível offline.`);
  };

  const handleDownloadOffline = async (book: BookMeta) => {
    if (!userId) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      notify('Você está offline. Conecte-se à internet para baixar este livro.');
      throw new Error('OFFLINE');
    }

    setDownloadingBookIds((prev) => new Set(prev).add(book.id));
    try {
      const { coverBlob } = await downloadBookForOffline(book);
      setOfflineBookIds((prev) => {
        const next = new Set(prev);
        next.add(book.id);
        return next;
      });
      if (coverBlob && !covers[book.id]) {
        revokeBlobCover(book.id);
        const url = URL.createObjectURL(coverBlob);
        blobCoverUrlsRef.current.set(book.id, url);
        setCovers((prev) => ({ ...prev, [book.id]: url }));
      }
      notify(`"${book.title}" pronto para leitura offline.`);
    } finally {
      setDownloadingBookIds((prev) => {
        const next = new Set(prev);
        next.delete(book.id);
        return next;
      });
    }
  };

  const handleRemoveOffline = async (bookId: string) => {
    try {
      await removeBookFromOffline(bookId);
      setOfflineBookIds((prev) => {
        const next = new Set(prev);
        next.delete(bookId);
        return next;
      });
      notify('Cópia offline removida. O livro continua na sua conta.');
    } catch {
      notify('Não foi possível remover a cópia offline.');
    }
  };

  const handleChangeCover = async (book: BookMeta, imageFile: File) => {
    if (!userId) return;
    if (!requireOnline()) {
      throw new Error('OFFLINE');
    }

    setUpdatingCoverBookIds((prev) => new Set(prev).add(book.id));
    try {
      const { book: updated, coverUrl } = await updateBookCoverInCloud(
        userId,
        book,
        imageFile
      );
      revokeBlobCover(book.id);
      setBooks((prev) => prev.map((b) => (b.id === book.id ? updated : b)));
      setCovers((prev) => ({ ...prev, [book.id]: coverUrl }));
      notify('Capa atualizada.');
    } catch (err) {
      if (err instanceof Error && err.message) {
        notify(err.message);
      } else {
        notify('Erro ao atualizar a capa.');
      }
      throw err;
    } finally {
      setUpdatingCoverBookIds((prev) => {
        const next = new Set(prev);
        next.delete(book.id);
        return next;
      });
    }
  };

  const handleRemoveCover = async (book: BookMeta) => {
    if (!userId || !requireOnline()) return;

    setUpdatingCoverBookIds((prev) => new Set(prev).add(book.id));
    try {
      const updated = await removeBookCoverInCloud(userId, book);
      revokeBlobCover(book.id);
      setBooks((prev) => prev.map((b) => (b.id === book.id ? updated : b)));
      setCovers((prev) => {
        const next = { ...prev };
        delete next[book.id];
        return next;
      });
      notify('Capa removida.');
    } catch {
      notify('Erro ao remover a capa.');
    } finally {
      setUpdatingCoverBookIds((prev) => {
        const next = new Set(prev);
        next.delete(book.id);
        return next;
      });
    }
  };

  const handleOpenBook = (bookId: string) => {
    if (!userId) return;
    if (
      typeof navigator !== 'undefined' &&
      !navigator.onLine &&
      !offlineBookIds.has(bookId)
    ) {
      notify('Você está offline. Este livro ainda não foi baixado.');
      return;
    }

    setBooks((prev) =>
      prev.map((b) => (b.id === bookId ? { ...b, lastOpenedAt: Date.now() } : b))
    );
    setOpenBookId(bookId);
    if (typeof navigator === 'undefined' || navigator.onLine) {
      updateBookLastOpenedInDb(userId, bookId).catch(() => {});
    }
  };

  const handleCloseReader = async () => {
    await flushPendingProgress();
    await refreshOfflineIds();
    setOpenBookId(null);
  };

  const handleProgressChange = useCallback(
    (bookId: string, progress: number, cfi: string) => {
      if (!userId) return;
      const now = Date.now();
      setBooks((prev) =>
        prev.map((b) =>
          b.id === bookId
            ? { ...b, progress, lastCfi: cfi, lastOpenedAt: now }
            : b
        )
      );

      pendingProgressRef.current = {
        ...pendingProgressRef.current,
        [bookId]: { progress, cfi, updatedAt: now },
      };

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        void savePendingProgressMap(userId, pendingProgressRef.current).catch(() => {});
        return;
      }

      if (progressTimerRef.current !== null) {
        window.clearTimeout(progressTimerRef.current);
      }
      progressTimerRef.current = window.setTimeout(() => {
        void flushPendingProgress(userId);
      }, 1200);
    },
    [userId, flushPendingProgress]
  );

  const handleCreateFolder = async (name: string) => {
    if (!userId || !requireOnline()) return;
    try {
      const folder = await createFolderInDb(userId, name);
      setFolders((prev) => [...prev, folder]);
      notify(`Pasta "${name}" criada.`);
    } catch {
      notify('Erro ao criar pasta.');
    }
  };

  const handleDeleteFolder = async (folderId: string) => {
    if (!userId || !requireOnline()) return;
    try {
      await deleteFolderInDb(userId, folderId);
      setFolders((prev) => prev.filter((f) => f.id !== folderId));
      setBooks((prev) =>
        prev.map((b) => (b.folderId === folderId ? { ...b, folderId: null } : b))
      );
      if (libraryFolderId === folderId) setLibraryFolderId(null);
      notify('Pasta removida. Os livros continuam em Meus Livros.');
    } catch {
      notify('Erro ao excluir pasta.');
    }
  };

  const handleMoveBook = async (bookId: string, folderId: string | null) => {
    if (!userId || !requireOnline()) return;
    try {
      await moveBookInDb(userId, bookId, folderId);
      setBooks((prev) =>
        prev.map((b) => (b.id === bookId ? { ...b, folderId } : b))
      );
      notify(folderId ? 'Livro movido para a pasta.' : 'Livro movido para Meus Livros.');
    } catch {
      notify('Erro ao mover livro.');
    }
  };

  const handleDeleteBook = async (bookId: string) => {
    if (!userId || !requireOnline()) return;
    const book = books.find((b) => b.id === bookId);
    if (!book) return;
    try {
      await deleteBookFromCloud(userId, book);
      revokeBlobCover(bookId);
      setBooks((prev) => prev.filter((b) => b.id !== bookId));
      setOfflineBookIds((prev) => {
        const next = new Set(prev);
        next.delete(bookId);
        return next;
      });
      setCovers((prev) => {
        const next = { ...prev };
        delete next[bookId];
        return next;
      });
      if (openBookId === bookId) setOpenBookId(null);
      notify('Livro removido.');
    } catch {
      notify('Erro ao remover livro.');
    }
  };

  const handleSaveProfile = async (
    name: string,
    style: ReadingStyle,
    existingId?: string
  ): Promise<ReadingProfile | null> => {
    if (!userId || !requireOnline()) return null;
    try {
      if (existingId && profiles.some((p) => p.id === existingId)) {
        const updated = await updateProfileInDb(userId, existingId, name, style);
        setProfiles((prev) => prev.map((p) => (p.id === existingId ? updated : p)));
        notify(`Perfil "${name}" salvo.`);
        return updated;
      }

      const created = await createProfileInDb(userId, name, style);
      setProfiles((prev) => [...prev, created]);
      notify(`Perfil "${name}" criado.`);
      return created;
    } catch {
      notify('Erro ao salvar perfil.');
      return null;
    }
  };

  const handleDeleteProfile = async (profileId: string) => {
    if (!userId || profiles.length <= 1 || !requireOnline()) return;
    try {
      await deleteProfileInDb(userId, profileId);
      const remaining = profiles.filter((p) => p.id !== profileId);
      setProfiles(remaining);
      if (defaultProfileId === profileId) {
        setDefaultProfileId(remaining[0].id);
        await updateDefaultProfileIdInDb(userId, remaining[0].id).catch(() => {});
      }
      setBooks((prev) =>
        prev.map((b) => (b.profileId === profileId ? { ...b, profileId: null } : b))
      );
      notify('Perfil excluído.');
    } catch {
      notify('Erro ao excluir perfil.');
    }
  };

  const handleSetDefaultProfile = async (profileId: string) => {
    if (!userId || !requireOnline()) return;
    try {
      await updateDefaultProfileIdInDb(userId, profileId);
      setDefaultProfileId(profileId);
      notify('Perfil definido como padrão.');
    } catch {
      notify('Erro ao atualizar perfil padrão.');
    }
  };

  const handleApplyProfileToAllBooks = async (profileId: string) => {
    if (!userId || !requireOnline()) return;
    try {
      await applyProfileToAllBooksInDb(userId, profileId);
      setDefaultProfileId(profileId);
      setBooks((prev) => prev.map((b) => ({ ...b, profileId })));
      notify('Perfil aplicado em todos os livros.');
    } catch {
      notify('Erro ao aplicar perfil nos livros.');
    }
  };

  const handleSelectBookProfile = async (bookId: string, profileId: string) => {
    if (!userId) return;
    setBooks((prev) =>
      prev.map((b) => (b.id === bookId ? { ...b, profileId } : b))
    );
    if (typeof navigator === 'undefined' || navigator.onLine) {
      await setBookProfileInDb(userId, bookId, profileId).catch(() => {});
    }
  };

  if (!authReady || (session && dataLoading)) {
    return (
      <LoadingScreen
        message={authReady ? 'Carregando sua estante...' : 'Conectando...'}
      />
    );
  }

  if (!session) {
    return <AuthPage />;
  }

  if (loadError || profiles.length === 0) {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-4 bg-brand-bg px-6 text-center text-brand-ink">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-cream text-brand-navy">
          <WifiOff className="h-5 w-5" />
        </span>
        <p className="max-w-sm text-sm font-medium text-brand-slate">
          {loadError || 'Não foi possível carregar sua estante agora.'}
        </p>
        <button
          onClick={() => {
            if (userId) void loadLibrary(userId, false);
          }}
          className="btn-press rounded-full bg-brand-navy px-6 py-2.5 text-sm font-semibold text-brand-white hover:bg-brand-ink"
        >
          Tentar novamente
        </button>
      </div>
    );
  }

  const activeBook = openBookId
    ? books.find((b) => b.id === openBookId) ?? null
    : null;

  const activeBookProfile = activeBook
    ? profiles.find((p) => p.id === (activeBook.profileId ?? defaultProfileId)) ??
      profiles[0]
    : profiles[0];

  return (
    <div className="min-h-[100dvh] bg-brand-bg text-brand-ink">
      {!activeBook && (
        <>
          <BottomNav
            activePage={activePage}
            onNavigate={setActivePage}
            canInstall={installState.canInstall}
            onInstall={installState.promptInstall}
          />

          <div key={activePage} className="animate-page-enter">
            {activePage === 'home' && (
              <HomePage
                userName={userName}
                books={books}
                covers={covers}
                onChangeUserName={handleChangeUserName}
                onOpenBook={handleOpenBook}
                onGoToLibrary={() => setActivePage('library')}
              />
            )}

            {activePage === 'library' && (
              <LibraryPage
                books={books}
                folders={folders}
                covers={covers}
                offlineBookIds={offlineBookIds}
                downloadingBookIds={downloadingBookIds}
                updatingCoverBookIds={updatingCoverBookIds}
                isOnline={isOnline}
                openFolderId={libraryFolderId}
                onChangeOpenFolder={setLibraryFolderId}
                onImportBook={handleImportBook}
                onOpenBook={handleOpenBook}
                onCreateFolder={handleCreateFolder}
                onDeleteFolder={handleDeleteFolder}
                onMoveBook={handleMoveBook}
                onDeleteBook={handleDeleteBook}
                onDownloadOffline={handleDownloadOffline}
                onRemoveOffline={handleRemoveOffline}
                onChangeCover={handleChangeCover}
                onRemoveCover={handleRemoveCover}
              />
            )}

            {activePage === 'settings' && (
              <SettingsPage
                userEmail={session.user.email ?? ''}
                profiles={profiles}
                defaultProfileId={defaultProfileId}
                installState={installState}
                onSaveProfile={handleSaveProfile}
                onDeleteProfile={handleDeleteProfile}
                onSetDefaultProfile={handleSetDefaultProfile}
                onApplyProfileToAllBooks={handleApplyProfileToAllBooks}
                onSignOut={handleSignOut}
              />
            )}
          </div>
        </>
      )}

      {activeBook && (
        <ReaderPage
          book={activeBook}
          profiles={profiles}
          activeProfile={activeBookProfile}
          onClose={handleCloseReader}
          onProgressChange={handleProgressChange}
          onSelectBookProfile={handleSelectBookProfile}
          onSaveNewProfile={(name, style) => handleSaveProfile(name, style)}
        />
      )}

      {toast && (
        <div className="animate-toast-in pointer-events-none fixed bottom-24 left-1/2 z-[60] px-4 md:bottom-6">
          <div className="whitespace-nowrap rounded-full bg-brand-navy px-4 py-2.5 text-xs font-medium text-brand-white shadow-pill">
            {toast}
          </div>
        </div>
      )}
    </div>
  );
}