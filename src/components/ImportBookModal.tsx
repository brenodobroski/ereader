import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FileUp, ImagePlus, Loader2, Upload, X } from 'lucide-react';
import { MAX_COVER_SIZE_BYTES } from '../lib/api';
import type { Folder } from '../types';

interface ImportBookModalProps {
  open: boolean;
  folders: Folder[];
  defaultFolderId: string | null;
  onClose: () => void;
  onImport: (
    file: File,
    folderId: string | null,
    customCoverFile?: File | null
  ) => Promise<void>;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ImportBookModal({
  open,
  folders,
  defaultFolderId,
  onClose,
  onImport,
}: ImportBookModalProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [customCoverFile, setCustomCoverFile] = useState<File | null>(null);
  const [customCoverPreview, setCustomCoverPreview] = useState<string | null>(null);
  const [folderId, setFolderId] = useState<string>(defaultFolderId ?? '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setFolderId(defaultFolderId ?? '');
    }
  }, [open, defaultFolderId]);

  useEffect(() => {
    if (!customCoverFile) {
      setCustomCoverPreview(null);
      return;
    }
    const url = URL.createObjectURL(customCoverFile);
    setCustomCoverPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [customCoverFile]);

  if (!open) return null;

  const clearCover = () => {
    setCustomCoverFile(null);
    if (coverInputRef.current) coverInputRef.current.value = '';
  };

  const resetAndClose = () => {
    if (loading) return;
    setSelectedFile(null);
    clearCover();
    setError(null);
    if (inputRef.current) inputRef.current.value = '';
    onClose();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.epub')) {
      setSelectedFile(null);
      setError('Selecione um arquivo válido no formato .epub.');
      return;
    }
    if (file.size > 50 * 1024 * 1024) {
      setSelectedFile(null);
      setError('O arquivo excede o limite de 50 MB.');
      return;
    }
    setSelectedFile(file);
  };

  const handleCoverChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Selecione uma imagem válida (JPG, PNG ou WebP) para a capa.');
      e.target.value = '';
      return;
    }
    if (file.size > MAX_COVER_SIZE_BYTES) {
      setError('A imagem da capa deve ter no máximo 10 MB.');
      e.target.value = '';
      return;
    }
    setCustomCoverFile(file);
  };

  const handleImportClick = async () => {
    if (!selectedFile) {
      setError('Escolha um arquivo EPUB antes de importar.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await onImport(selectedFile, folderId || null, customCoverFile);
      setSelectedFile(null);
      clearCover();
      if (inputRef.current) inputRef.current.value = '';
      onClose();
    } catch (err) {
      if (err instanceof Error && err.message === 'OFFLINE') {
        setError('Você está offline. Conecte-se à internet para importar livros.');
      } else if (err instanceof Error && err.message) {
        setError(err.message);
      } else {
        setError(
          'Não foi possível importar este EPUB. Verifique sua conexão e se o arquivo não possui DRM.'
        );
      }
    } finally {
      setLoading(false);
    }
  };

  return createPortal(
    <div
      className="animate-backdrop-in fixed inset-0 z-50 flex items-end justify-center bg-brand-ink/45 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={resetAndClose}
    >
      <div
        className="animate-sheet-up safe-bottom-sheet max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-brand-bg px-5 pt-5 shadow-soft sm:rounded-3xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-brand-ink">Adicionar livro</h2>
            <p className="text-xs text-brand-muted">
              O EPUB será salvo na sua conta (máx. 50 MB)
            </p>
          </div>
          <button
            onClick={resetAndClose}
            aria-label="Fechar"
            className="btn-press flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-cream text-brand-slate hover:text-brand-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <input
          ref={inputRef}
          type="file"
          accept=".epub,application/epub+zip"
          onChange={handleFileChange}
          className="hidden"
        />

        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={loading}
          className={`btn-press flex w-full flex-col items-center justify-center gap-2.5 rounded-2xl border-2 border-dashed px-4 py-5 text-center ${
            selectedFile
              ? 'border-brand-mint bg-brand-mint/15'
              : 'border-brand-pale bg-brand-white hover:border-brand-mid'
          }`}
        >
          <span
            className={`flex h-11 w-11 items-center justify-center rounded-full ${
              selectedFile ? 'bg-brand-mint text-brand-ink' : 'bg-brand-cream text-brand-navy'
            }`}
          >
            {selectedFile ? <FileUp className="h-5 w-5" /> : <Upload className="h-5 w-5" />}
          </span>

          {selectedFile ? (
            <div className="max-w-full">
              <p className="truncate text-sm font-semibold text-brand-ink">
                {selectedFile.name}
              </p>
              <p className="mt-0.5 text-xs text-brand-slate">
                {formatFileSize(selectedFile.size)} • Toque para trocar
              </p>
            </div>
          ) : (
            <div>
              <p className="text-sm font-semibold text-brand-ink">
                Selecionar arquivo EPUB
              </p>
              <p className="mt-0.5 text-xs text-brand-muted">
                Toque para abrir seus arquivos
              </p>
            </div>
          )}
        </button>

        {/* Capa personalizada opcional */}
        <div className="mt-3.5">
          <span className="mb-1.5 block text-xs font-medium text-brand-slate">
            Capa personalizada (opcional)
          </span>

          <input
            ref={coverInputRef}
            type="file"
            accept="image/*"
            onChange={handleCoverChange}
            className="hidden"
          />

          <div className="flex items-center gap-3 rounded-2xl border border-brand-pale bg-brand-white p-2.5">
            {customCoverPreview ? (
              <img
                src={customCoverPreview}
                alt="Prévia da capa escolhida"
                className="aspect-[2/3] w-12 shrink-0 rounded-lg border border-brand-pale/60 object-cover"
              />
            ) : (
              <span className="flex aspect-[2/3] w-12 shrink-0 items-center justify-center rounded-lg bg-brand-cream text-brand-slate">
                <ImagePlus className="h-4 w-4" />
              </span>
            )}

            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-brand-ink">
                {customCoverFile ? customCoverFile.name : 'Usar capa do EPUB'}
              </p>
              <p className="text-[11px] text-brand-muted">
                {customCoverFile
                  ? 'Esta imagem substituirá a capa original'
                  : 'Ou escolha uma imagem (JPG, PNG, WebP)'}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                disabled={loading}
                onClick={() => coverInputRef.current?.click()}
                className="btn-press rounded-full bg-brand-cream px-3 py-1.5 text-xs font-semibold text-brand-ink hover:bg-brand-pale/70"
              >
                {customCoverFile ? 'Trocar' : 'Escolher'}
              </button>
              {customCoverFile && (
                <button
                  type="button"
                  disabled={loading}
                  onClick={clearCover}
                  aria-label="Remover capa personalizada"
                  className="btn-press flex h-7 w-7 items-center justify-center rounded-full bg-brand-red-tint text-brand-red-deep hover:bg-brand-red/15"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        {folders.length > 0 && (
          <div className="mt-3.5">
            <label className="mb-1.5 block text-xs font-medium text-brand-slate">
              Guardar na pasta (opcional)
            </label>
            <select
              value={folderId}
              onChange={(e) => setFolderId(e.target.value)}
              disabled={loading}
              className="w-full rounded-xl border border-brand-pale bg-brand-white px-3.5 py-2.5 text-sm text-brand-ink outline-none focus:border-brand-navy"
            >
              <option value="">Sem pasta</option>
              {folders.map((folder) => (
                <option key={folder.id} value={folder.id}>
                  {folder.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {error && (
          <div className="mt-3.5 rounded-xl bg-brand-red-tint px-3.5 py-2.5 text-xs font-medium text-brand-red-deep">
            {error}
          </div>
        )}

        <button
          type="button"
          onClick={handleImportClick}
          disabled={loading || !selectedFile}
          className="btn-press mt-4 flex w-full items-center justify-center gap-2 rounded-full bg-brand-navy px-5 py-3 text-sm font-semibold text-brand-white hover:bg-brand-ink disabled:cursor-not-allowed disabled:bg-brand-light disabled:text-brand-white"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Enviando...
            </>
          ) : (
            'Importar'
          )}
        </button>
      </div>
    </div>,
    document.body
  );
}