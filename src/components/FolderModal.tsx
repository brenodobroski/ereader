import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  CloudOff,
  Download,
  FolderOpen,
  FolderPlus,
  ImagePlus,
  Loader2,
  Trash2,
  X,
} from 'lucide-react';
import { MAX_COVER_SIZE_BYTES } from '../lib/api';
import { COVER_FALLBACK_COLORS } from '../lib/defaults';
import type { BookMeta, Folder } from '../types';

interface CreateFolderModalProps {
  open: boolean;
  onClose: () => void;
  onCreate: (name: string) => void;
}

export function CreateFolderModal({ open, onClose, onCreate }: CreateFolderModalProps) {
  const [name, setName] = useState('');

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    onCreate(trimmed);
    setName('');
    onClose();
  };

  return createPortal(
    <div
      className="animate-backdrop-in fixed inset-0 z-50 flex items-end justify-center bg-brand-ink/45 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        className="animate-sheet-up safe-bottom-sheet w-full max-w-sm rounded-t-3xl bg-brand-bg px-5 pt-5 shadow-soft sm:rounded-3xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-mint/45 text-brand-ink">
              <FolderPlus className="h-4 w-4" />
            </span>
            <h2 className="text-base font-semibold text-brand-ink">Nova pasta</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="btn-press flex h-8 w-8 items-center justify-center rounded-full bg-brand-cream text-brand-slate hover:text-brand-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <input
          autoFocus
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Ex.: Ficção, Estudo, Favoritos"
          maxLength={32}
          className="w-full rounded-xl border border-brand-pale bg-brand-white px-4 py-3 text-sm text-brand-ink placeholder:text-brand-mid outline-none focus:border-brand-navy"
        />

        <button
          type="submit"
          disabled={!name.trim()}
          className="btn-press mt-4 w-full rounded-full bg-brand-navy py-3 text-sm font-semibold text-brand-white hover:bg-brand-ink disabled:bg-brand-light"
        >
          Criar pasta
        </button>
      </form>
    </div>,
    document.body
  );
}

interface FolderActionsModalProps {
  folder: Folder | null;
  bookCount: number;
  onClose: () => void;
  onOpen: (folderId: string) => void;
  onDelete: (folderId: string) => void;
}

export function FolderActionsModal({
  folder,
  bookCount,
  onClose,
  onOpen,
  onDelete,
}: FolderActionsModalProps) {
  if (!folder) return null;

  return createPortal(
    <div
      className="animate-backdrop-in fixed inset-0 z-50 flex items-end justify-center bg-brand-ink/45 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="animate-sheet-up safe-bottom-sheet w-full max-w-sm rounded-t-3xl bg-brand-bg px-5 pt-5 shadow-soft sm:rounded-3xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-cream text-brand-navy">
              <FolderOpen className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-base font-semibold text-brand-ink">
                {folder.name}
              </h2>
              <p className="text-xs text-brand-muted">
                {bookCount === 0
                  ? 'Pasta vazia'
                  : bookCount === 1
                    ? '1 livro'
                    : `${bookCount} livros`}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Fechar"
            className="btn-press flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-cream text-brand-slate hover:text-brand-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <button
          onClick={() => {
            onOpen(folder.id);
            onClose();
          }}
          className="btn-press flex w-full items-center justify-center gap-2 rounded-full bg-brand-navy py-3 text-sm font-semibold text-brand-white hover:bg-brand-ink"
        >
          <FolderOpen className="h-4 w-4" />
          Abrir pasta
        </button>

        <button
          onClick={() => {
            onDelete(folder.id);
            onClose();
          }}
          className="btn-press mt-2.5 flex w-full items-center justify-center gap-2 rounded-full bg-brand-red-tint py-3 text-sm font-semibold text-brand-red-deep hover:bg-brand-red/15"
        >
          <Trash2 className="h-4 w-4" />
          Excluir pasta
        </button>
        <p className="mt-2 text-center text-[11px] text-brand-muted">
          Os livros desta pasta continuam salvos em Meus Livros.
        </p>
      </div>
    </div>,
    document.body
  );
}

interface BookActionsModalProps {
  book: BookMeta | null;
  coverUrl?: string;
  folders: Folder[];
  isOffline: boolean;
  isDownloadingOffline: boolean;
  isUpdatingCover: boolean;
  isOnline: boolean;
  onClose: () => void;
  onMove: (bookId: string, folderId: string | null) => void;
  onDelete: (bookId: string) => void;
  onDownloadOffline: (book: BookMeta) => Promise<void>;
  onRemoveOffline: (bookId: string) => Promise<void>;
  onChangeCover: (book: BookMeta, imageFile: File) => Promise<void>;
  onRemoveCover: (book: BookMeta) => Promise<void>;
}

export function BookActionsModal({
  book,
  coverUrl,
  folders,
  isOffline,
  isDownloadingOffline,
  isUpdatingCover,
  isOnline,
  onClose,
  onMove,
  onDelete,
  onDownloadOffline,
  onRemoveOffline,
  onChangeCover,
  onRemoveCover,
}: BookActionsModalProps) {
  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    setLocalError(null);
  }, [book?.id]);

  if (!book) return null;

  const fallbackBg =
    COVER_FALLBACK_COLORS[
      Math.abs(
        book.title.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0)
      ) % COVER_FALLBACK_COLORS.length
    ];

  const handleCoverPicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setLocalError(null);
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setLocalError('Selecione uma imagem válida (JPG, PNG ou WebP).');
      return;
    }
    if (file.size > MAX_COVER_SIZE_BYTES) {
      setLocalError('A imagem da capa deve ter no máximo 10 MB.');
      return;
    }

    try {
      await onChangeCover(book, file);
    } catch (err) {
      if (err instanceof Error && err.message && err.message !== 'OFFLINE') {
        setLocalError(err.message);
      }
    }
  };

  const handleDownloadClick = async () => {
    setLocalError(null);
    try {
      await onDownloadOffline(book);
    } catch {
      setLocalError('Não foi possível baixar o livro agora. Verifique sua conexão.');
    }
  };

  return createPortal(
    <div
      className="animate-backdrop-in fixed inset-0 z-50 flex items-end justify-center bg-brand-ink/45 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="animate-sheet-up safe-bottom-sheet max-h-[90dvh] w-full max-w-sm overflow-y-auto rounded-t-3xl bg-brand-bg px-5 pt-5 shadow-soft sm:rounded-3xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabeçalho com prévia da capa */}
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            {coverUrl ? (
              <img
                src={coverUrl}
                alt={book.title}
                className="aspect-[2/3] w-12 shrink-0 rounded-lg border border-brand-pale/70 object-cover shadow-sm"
              />
            ) : (
              <span
                style={{ backgroundColor: fallbackBg }}
                className="flex aspect-[2/3] w-12 shrink-0 items-center justify-center rounded-lg font-serif text-lg font-semibold text-brand-white shadow-sm"
              >
                {book.title.charAt(0).toUpperCase()}
              </span>
            )}
            <div className="min-w-0">
              <h2 className="line-clamp-2 text-base font-semibold leading-snug text-brand-ink">
                {book.title}
              </h2>
              <p className="truncate text-xs text-brand-muted">{book.author}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Fechar"
            className="btn-press flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-cream text-brand-slate hover:text-brand-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Disponibilidade offline */}
        <div className="mb-3 rounded-2xl border border-brand-pale/70 bg-brand-white p-3">
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-brand-muted">
            Leitura offline
          </p>
          {isOffline ? (
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-ink">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-brand-navy" />
                Disponível offline
              </span>
              <button
                type="button"
                onClick={() => {
                  void onRemoveOffline(book.id);
                }}
                className="btn-press inline-flex items-center gap-1 rounded-full bg-brand-cream px-3 py-1.5 text-xs font-semibold text-brand-slate hover:bg-brand-red-tint hover:text-brand-red-deep"
              >
                <CloudOff className="h-3.5 w-3.5" />
                Remover
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={isDownloadingOffline || !isOnline}
              onClick={() => {
                void handleDownloadClick();
              }}
              className="btn-press flex w-full items-center justify-center gap-2 rounded-full bg-brand-mint/65 py-2.5 text-xs font-semibold text-brand-ink hover:bg-brand-mint disabled:opacity-55"
            >
              {isDownloadingOffline ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Baixando para offline...
                </>
              ) : (
                <>
                  <Download className="h-3.5 w-3.5" />
                  {isOnline ? 'Baixar para offline' : 'Sem conexão para baixar'}
                </>
              )}
            </button>
          )}
        </div>

        {/* Capa do livro */}
        <div className="mb-4 rounded-2xl border border-brand-pale/70 bg-brand-white p-3">
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-brand-muted">
            Capa do livro
          </p>
          <input
            ref={coverInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => {
              void handleCoverPicked(e);
            }}
            className="hidden"
          />
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isUpdatingCover || !isOnline}
              onClick={() => coverInputRef.current?.click()}
              className="btn-press flex flex-1 items-center justify-center gap-2 rounded-full bg-brand-cream py-2.5 text-xs font-semibold text-brand-ink hover:bg-brand-pale/70 disabled:opacity-55"
            >
              {isUpdatingCover ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Salvando capa...
                </>
              ) : (
                <>
                  <ImagePlus className="h-3.5 w-3.5" />
                  {book.coverPath ? 'Alterar capa' : 'Incluir capa'}
                </>
              )}
            </button>

            {book.coverPath && (
              <button
                type="button"
                disabled={isUpdatingCover || !isOnline}
                onClick={() => {
                  setLocalError(null);
                  void onRemoveCover(book);
                }}
                className="btn-press shrink-0 rounded-full bg-brand-red-tint px-3.5 py-2.5 text-xs font-semibold text-brand-red-deep hover:bg-brand-red/15 disabled:opacity-55"
              >
                Remover
              </button>
            )}
          </div>
        </div>

        {localError && (
          <div className="mb-3 rounded-xl bg-brand-red-tint px-3.5 py-2 text-xs font-medium text-brand-red-deep">
            {localError}
          </div>
        )}

        <p className="mb-2 text-xs font-medium text-brand-slate">Mover para pasta</p>
        <div className="max-h-40 space-y-1.5 overflow-y-auto">
          <button
            onClick={() => {
              onMove(book.id, null);
              onClose();
            }}
            className={`btn-press flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium ${
              book.folderId === null
                ? 'bg-brand-mint/45 text-brand-ink'
                : 'bg-brand-white text-brand-slate hover:bg-brand-cream'
            }`}
          >
            <span>Sem pasta (Meus Livros)</span>
            {book.folderId === null && <span className="text-xs">Atual</span>}
          </button>

          {folders.map((folder) => {
            const active = book.folderId === folder.id;
            return (
              <button
                key={folder.id}
                onClick={() => {
                  onMove(book.id, folder.id);
                  onClose();
                }}
                className={`btn-press flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium ${
                  active
                    ? 'bg-brand-mint/45 text-brand-ink'
                    : 'bg-brand-white text-brand-slate hover:bg-brand-cream'
                }`}
              >
                <span className="truncate">{folder.name}</span>
                {active && <span className="text-xs">Atual</span>}
              </button>
            );
          })}
        </div>

        <button
          onClick={() => {
            onDelete(book.id);
            onClose();
          }}
          className="btn-press mt-4 flex w-full items-center justify-center gap-2 rounded-full bg-brand-red-tint py-3 text-sm font-semibold text-brand-red-deep hover:bg-brand-red/15"
        >
          <Trash2 className="h-4 w-4" />
          Remover livro
        </button>
      </div>
    </div>,
    document.body
  );
}