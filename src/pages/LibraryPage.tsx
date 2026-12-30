import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  FolderOpen,
  FolderPlus,
  Loader2,
  MoreVertical,
  Plus,
  Trash2,
  WifiOff,
} from 'lucide-react';
import { BookCover } from '../components/BookCover';
import {
  BookActionsModal,
  CreateFolderModal,
  FolderActionsModal,
} from '../components/FolderModal';
import { ImportBookModal } from '../components/ImportBookModal';
import { COVER_FALLBACK_COLORS } from '../lib/defaults';
import type { BookMeta, Folder } from '../types';

interface LibraryPageProps {
  books: BookMeta[];
  folders: Folder[];
  covers: Record<string, string>;
  offlineBookIds: Set<string>;
  downloadingBookIds: Set<string>;
  updatingCoverBookIds: Set<string>;
  isOnline: boolean;
  openFolderId: string | null;
  onChangeOpenFolder: (folderId: string | null) => void;
  onImportBook: (
    file: File,
    folderId: string | null,
    customCoverFile?: File | null
  ) => Promise<void>;
  onOpenBook: (bookId: string) => void;
  onCreateFolder: (name: string) => void;
  onDeleteFolder: (folderId: string) => void;
  onMoveBook: (bookId: string, folderId: string | null) => void;
  onDeleteBook: (bookId: string) => void;
  onDownloadOffline: (book: BookMeta) => Promise<void>;
  onRemoveOffline: (bookId: string) => Promise<void>;
  onChangeCover: (book: BookMeta, imageFile: File) => Promise<void>;
  onRemoveCover: (book: BookMeta) => Promise<void>;
}

function getFallbackColor(title: string): string {
  const hash = title.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  return COVER_FALLBACK_COLORS[Math.abs(hash) % COVER_FALLBACK_COLORS.length];
}

export function LibraryPage({
  books,
  folders,
  covers,
  offlineBookIds,
  downloadingBookIds,
  updatingCoverBookIds,
  isOnline,
  openFolderId,
  onChangeOpenFolder,
  onImportBook,
  onOpenBook,
  onCreateFolder,
  onDeleteFolder,
  onMoveBook,
  onDeleteBook,
  onDownloadOffline,
  onRemoveOffline,
  onChangeCover,
  onRemoveCover,
}: LibraryPageProps) {
  const [importOpen, setImportOpen] = useState(false);
  const [createFolderOpen, setCreateFolderOpen] = useState(false);
  const [actionBookId, setActionBookId] = useState<string | null>(null);
  const [actionFolderId, setActionFolderId] = useState<string | null>(null);

  const activeFolder = useMemo(
    () => (openFolderId ? folders.find((f) => f.id === openFolderId) ?? null : null),
    [folders, openFolderId]
  );

  // Volta para a raiz caso a pasta aberta tenha sido excluída
  useEffect(() => {
    if (openFolderId && !activeFolder) {
      onChangeOpenFolder(null);
    }
  }, [openFolderId, activeFolder, onChangeOpenFolder]);

  // Botão Voltar do Android fecha modais abertos e depois sai da pasta
  useEffect(() => {
    const handleBack = (e: Event) => {
      if (actionBookId) {
        e.preventDefault();
        setActionBookId(null);
      } else if (actionFolderId) {
        e.preventDefault();
        setActionFolderId(null);
      } else if (createFolderOpen) {
        e.preventDefault();
        setCreateFolderOpen(false);
      } else if (importOpen) {
        e.preventDefault();
        setImportOpen(false);
      } else if (openFolderId) {
        e.preventDefault();
        onChangeOpenFolder(null);
      }
    };
    window.addEventListener('estante:back', handleBack);
    return () => window.removeEventListener('estante:back', handleBack);
  }, [
    actionBookId,
    actionFolderId,
    createFolderOpen,
    importOpen,
    openFolderId,
    onChangeOpenFolder,
  ]);

  const folderIdSet = useMemo(() => new Set(folders.map((f) => f.id)), [folders]);

  const booksByFolder = useMemo(() => {
    const map = new Map<string, BookMeta[]>();
    for (const folder of folders) {
      map.set(folder.id, []);
    }
    for (const book of books) {
      if (book.folderId && map.has(book.folderId)) {
        map.get(book.folderId)!.push(book);
      }
    }
    for (const list of map.values()) {
      list.sort((a, b) => b.addedAt - a.addedAt);
    }
    return map;
  }, [books, folders]);

  const looseBooks = useMemo(
    () =>
      books
        .filter((b) => !b.folderId || !folderIdSet.has(b.folderId))
        .sort((a, b) => b.addedAt - a.addedAt),
    [books, folderIdSet]
  );

  const activeFolderBooks = useMemo(
    () => (activeFolder ? booksByFolder.get(activeFolder.id) ?? [] : []),
    [activeFolder, booksByFolder]
  );

  const actionBook = actionBookId
    ? books.find((b) => b.id === actionBookId) ?? null
    : null;

  const actionFolder = actionFolderId
    ? folders.find((f) => f.id === actionFolderId) ?? null
    : null;

  const renderBookCard = (book: BookMeta, index: number) => {
    const isOffline = offlineBookIds.has(book.id);
    const isDownloading = downloadingBookIds.has(book.id);
    const dimmed = !isOnline && !isOffline;

    return (
      <article
        key={book.id}
        style={{ animationDelay: `${Math.min(index, 10) * 35}ms` }}
        className="animate-card-enter group flex flex-col"
      >
        <div className="relative">
          <button
            onClick={() => onOpenBook(book.id)}
            className={`card-lift block w-full text-left ${dimmed ? 'opacity-55' : ''}`}
          >
            <BookCover
              title={book.title}
              author={book.author}
              coverUrl={covers[book.id]}
            />
          </button>

          <button
            onClick={(e) => {
              e.stopPropagation();
              setActionBookId(book.id);
            }}
            aria-label={`Opções de ${book.title}`}
            className="btn-press absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-brand-white/90 text-brand-ink shadow-card backdrop-blur-sm hover:bg-brand-white"
          >
            <MoreVertical className="h-3.5 w-3.5" />
          </button>

          {isDownloading ? (
            <span className="pointer-events-none absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-full bg-brand-white/95 px-2 py-0.5 text-[10px] font-semibold text-brand-ink shadow-sm backdrop-blur-sm">
              <Loader2 className="h-3 w-3 animate-spin" />
              Baixando
            </span>
          ) : isOffline ? (
            <span
              title="Disponível offline"
              className="pointer-events-none absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-full bg-brand-mint/95 px-2 py-0.5 text-[10px] font-semibold text-brand-ink shadow-sm backdrop-blur-sm"
            >
              <Check className="h-2.5 w-2.5" strokeWidth={3} />
              Offline
            </span>
          ) : null}
        </div>

        <button
          onClick={() => onOpenBook(book.id)}
          className="mt-2.5 text-left transition active:opacity-70"
        >
          <h2 className="text-sm font-semibold leading-snug text-brand-ink line-clamp-2">
            {book.title}
          </h2>
          <p className="mt-0.5 text-xs font-medium text-brand-muted">
            {book.progress}%
          </p>
        </button>
      </article>
    );
  };

  const renderFolderCard = (folder: Folder, index: number) => {
    const folderBooks = booksByFolder.get(folder.id) ?? [];
    const previewBooks = folderBooks.slice(0, 4);
    const offlineCount = folderBooks.filter((b) => offlineBookIds.has(b.id)).length;

    return (
      <article
        key={folder.id}
        style={{ animationDelay: `${Math.min(index, 10) * 35}ms` }}
        className="animate-card-enter group flex flex-col"
      >
        <div className="relative">
          <button
            onClick={() => onChangeOpenFolder(folder.id)}
            className="card-lift flex aspect-[2/3] w-full flex-col overflow-hidden rounded-xl border border-brand-pale/90 bg-brand-cream text-left shadow-card"
          >
            {/* Faixa superior remetendo à aba da pasta */}
            <div className="flex h-6 shrink-0 items-center gap-1.5 border-b border-brand-pale/70 bg-brand-bg/85 px-2.5">
              <FolderOpen className="h-3 w-3 shrink-0 text-brand-navy" />
              <span className="text-[10px] font-semibold uppercase tracking-wider text-brand-slate">
                Pasta
              </span>
            </div>

            {/* Prévia visual das capas dentro da pasta */}
            <div className="flex flex-1 items-center justify-center p-2.5">
              {previewBooks.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-1.5 text-brand-muted">
                  <FolderOpen className="h-9 w-9 opacity-45" />
                  <span className="text-[11px] font-medium opacity-75">Vazia</span>
                </div>
              ) : previewBooks.length === 1 ? (
                <div className="h-[88%] w-[78%] overflow-hidden rounded-lg border border-brand-pale/70 shadow-sm">
                  {covers[previewBooks[0].id] ? (
                    <img
                      src={covers[previewBooks[0].id]}
                      alt=""
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div
                      style={{ backgroundColor: getFallbackColor(previewBooks[0].title) }}
                      className="flex h-full w-full items-center justify-center font-serif text-2xl font-semibold text-brand-white"
                    >
                      {previewBooks[0].title.charAt(0).toUpperCase()}
                    </div>
                  )}
                </div>
              ) : (
                <div className="grid h-full w-full grid-cols-2 grid-rows-2 gap-1.5">
                  {[0, 1, 2, 3].map((slot) => {
                    const item = previewBooks[slot];
                    if (!item) {
                      return (
                        <div
                          key={slot}
                          className="rounded-md border border-dashed border-brand-pale/80 bg-brand-bg/55"
                        />
                      );
                    }
                    return (
                      <div
                        key={item.id}
                        className="overflow-hidden rounded-md border border-brand-pale/60 shadow-sm"
                      >
                        {covers[item.id] ? (
                          <img
                            src={covers[item.id]}
                            alt=""
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div
                            style={{ backgroundColor: getFallbackColor(item.title) }}
                            className="flex h-full w-full items-center justify-center font-serif text-sm font-semibold text-brand-white"
                          >
                            {item.title.charAt(0).toUpperCase()}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </button>

          <button
            onClick={(e) => {
              e.stopPropagation();
              setActionFolderId(folder.id);
            }}
            aria-label={`Opções da pasta ${folder.name}`}
            className="btn-press absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-brand-white/90 text-brand-ink shadow-card backdrop-blur-sm hover:bg-brand-white"
          >
            <MoreVertical className="h-3.5 w-3.5" />
          </button>

          {offlineCount > 0 && (
            <span
              title={`${offlineCount} disponível(is) offline`}
              className="pointer-events-none absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-full bg-brand-mint/95 px-2 py-0.5 text-[10px] font-semibold text-brand-ink shadow-sm backdrop-blur-sm"
            >
              <Check className="h-2.5 w-2.5" strokeWidth={3} />
              {offlineCount} offline
            </span>
          )}
        </div>

        <button
          onClick={() => onChangeOpenFolder(folder.id)}
          className="mt-2.5 text-left transition active:opacity-70"
        >
          <h2 className="text-sm font-semibold leading-snug text-brand-ink line-clamp-2">
            {folder.name}
          </h2>
          <p className="mt-0.5 text-xs font-medium text-brand-muted">
            {folderBooks.length === 0
              ? 'Vazia'
              : folderBooks.length === 1
                ? '1 livro'
                : `${folderBooks.length} livros`}
          </p>
        </button>
      </article>
    );
  };

  return (
    <main className="safe-top safe-bottom-page mx-auto w-full max-w-5xl px-6">
      {!isOnline && (
        <div className="mb-4 flex items-center gap-2 rounded-2xl border border-brand-pale bg-brand-cream px-4 py-2.5 text-xs font-medium text-brand-ink">
          <WifiOff className="h-4 w-4 shrink-0 text-brand-navy" />
          <span>
            Modo offline • {offlineBookIds.size}{' '}
            {offlineBookIds.size === 1
              ? 'livro disponível para leitura'
              : 'livros disponíveis para leitura'}
          </span>
        </div>
      )}

      {activeFolder ? (
        <div key={`folder-${activeFolder.id}`} className="animate-page-enter">
          <button
            onClick={() => onChangeOpenFolder(null)}
            className="btn-press mb-4 inline-flex items-center gap-1 rounded-full bg-brand-cream px-3.5 py-2 text-xs font-semibold text-brand-ink hover:bg-brand-pale/60"
          >
            <ChevronLeft className="h-4 w-4" />
            Meus Livros
          </button>

          <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h1 className="truncate font-serif text-2xl font-semibold tracking-tight text-brand-ink md:text-3xl">
                {activeFolder.name}
              </h1>
              <p className="mt-0.5 text-xs font-medium text-brand-muted">
                {activeFolderBooks.length === 0
                  ? 'Pasta vazia'
                  : activeFolderBooks.length === 1
                    ? '1 livro nesta pasta'
                    : `${activeFolderBooks.length} livros nesta pasta`}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <button
                onClick={() => {
                  onDeleteFolder(activeFolder.id);
                  onChangeOpenFolder(null);
                }}
                aria-label="Excluir pasta"
                title="Excluir pasta"
                className="btn-press flex h-10 w-10 items-center justify-center rounded-full bg-brand-red-tint text-brand-red-deep hover:bg-brand-red/15"
              >
                <Trash2 className="h-4 w-4" />
              </button>
              <button
                onClick={() => setImportOpen(true)}
                className="btn-press inline-flex items-center gap-1.5 rounded-full bg-brand-navy px-4 py-2.5 text-sm font-semibold text-brand-white shadow-card hover:bg-brand-ink"
              >
                <Plus className="h-4 w-4" />
                Adicionar
              </button>
            </div>
          </header>

          {activeFolderBooks.length === 0 ? (
            <div className="animate-card-enter mt-6 flex flex-col items-center rounded-3xl border border-dashed border-brand-pale bg-brand-white/70 px-6 py-14 text-center">
              <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-brand-cream text-brand-navy">
                <FolderOpen className="h-5 w-5" />
              </span>
              <p className="text-sm font-semibold text-brand-ink">
                Esta pasta ainda não tem livros
              </p>
              <p className="mt-1 max-w-xs text-xs text-brand-muted">
                Adicione um EPUB novo ou mova um livro existente pelos 3 pontinhos dele.
              </p>
              <button
                onClick={() => setImportOpen(true)}
                className="btn-press mt-5 inline-flex items-center gap-1.5 rounded-full bg-brand-navy px-5 py-2.5 text-xs font-semibold text-brand-white hover:bg-brand-ink"
              >
                <Plus className="h-4 w-4" />
                Adicionar livro nesta pasta
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
              {activeFolderBooks.map((book, index) => renderBookCard(book, index))}
            </div>
          )}
        </div>
      ) : (
        <div key="library-root" className="animate-page-enter">
          <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <h1 className="font-serif text-2xl font-semibold tracking-tight text-brand-ink md:text-3xl">
              Meus Livros
            </h1>
            <div className="flex shrink-0 items-center gap-2">
              <button
                onClick={() => setCreateFolderOpen(true)}
                className="btn-press inline-flex items-center gap-1.5 rounded-full border border-brand-pale bg-brand-white px-3.5 py-2.5 text-xs font-semibold text-brand-ink shadow-card hover:border-brand-mid"
              >
                <FolderPlus className="h-4 w-4" />
                <span className="hidden sm:inline">Nova pasta</span>
              </button>
              <button
                onClick={() => setImportOpen(true)}
                className="btn-press inline-flex items-center gap-1.5 rounded-full bg-brand-navy px-4 py-2.5 text-sm font-semibold text-brand-white shadow-card hover:bg-brand-ink"
              >
                <Plus className="h-4 w-4" />
                Adicionar
              </button>
            </div>
          </header>

          {folders.length === 0 && looseBooks.length === 0 ? (
            <div className="animate-card-enter mt-6 flex flex-col items-center rounded-3xl border border-dashed border-brand-pale bg-brand-white/70 px-6 py-14 text-center">
              <p className="text-sm font-semibold text-brand-ink">
                Nenhum livro adicionado
              </p>
              <p className="mt-1 text-xs text-brand-muted">
                Toque em "+ Adicionar" no topo para importar um arquivo EPUB.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
              {folders.map((folder, index) => renderFolderCard(folder, index))}
              {looseBooks.map((book, index) =>
                renderBookCard(book, folders.length + index)
              )}
            </div>
          )}
        </div>
      )}

      <ImportBookModal
        open={importOpen}
        folders={folders}
        defaultFolderId={activeFolder?.id ?? null}
        onClose={() => setImportOpen(false)}
        onImport={onImportBook}
      />

      <CreateFolderModal
        open={createFolderOpen}
        onClose={() => setCreateFolderOpen(false)}
        onCreate={onCreateFolder}
      />

      <FolderActionsModal
        folder={actionFolder}
        bookCount={
          actionFolder ? (booksByFolder.get(actionFolder.id) ?? []).length : 0
        }
        onClose={() => setActionFolderId(null)}
        onOpen={(folderId) => onChangeOpenFolder(folderId)}
        onDelete={onDeleteFolder}
      />

      <BookActionsModal
        book={actionBook}
        coverUrl={actionBook ? covers[actionBook.id] : undefined}
        folders={folders}
        isOffline={actionBook ? offlineBookIds.has(actionBook.id) : false}
        isDownloadingOffline={
          actionBook ? downloadingBookIds.has(actionBook.id) : false
        }
        isUpdatingCover={
          actionBook ? updatingCoverBookIds.has(actionBook.id) : false
        }
        isOnline={isOnline}
        onClose={() => setActionBookId(null)}
        onMove={onMoveBook}
        onDelete={onDeleteBook}
        onDownloadOffline={onDownloadOffline}
        onRemoveOffline={onRemoveOffline}
        onChangeCover={onChangeCover}
        onRemoveCover={onRemoveCover}
      />
    </main>
  );
}