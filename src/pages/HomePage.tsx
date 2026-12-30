import { useMemo, useState } from 'react';
import { ArrowRight, BookOpen, Check, Pencil, Search, X } from 'lucide-react';
import { AppLogo } from '../components/AppLogo';
import { BookCover } from '../components/BookCover';
import type { BookMeta } from '../types';

interface HomePageProps {
  userName: string;
  books: BookMeta[];
  covers: Record<string, string>;
  onChangeUserName: (name: string) => void;
  onOpenBook: (bookId: string) => void;
  onGoToLibrary: () => void;
}

export function HomePage({
  userName,
  books,
  covers,
  onChangeUserName,
  onOpenBook,
  onGoToLibrary,
}: HomePageProps) {
  const [search, setSearch] = useState('');
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState(userName);

  const lastBook = useMemo(() => {
    if (books.length === 0) return null;
    const sorted = [...books].sort((a, b) => {
      const aTime = a.lastOpenedAt ?? a.addedAt;
      const bTime = b.lastOpenedAt ?? b.addedAt;
      return bTime - aTime;
    });
    return sorted[0];
  }, [books]);

  const filteredBooks = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return [];
    return books.filter(
      (b) =>
        b.title.toLowerCase().includes(q) || b.author.toLowerCase().includes(q)
    );
  }, [books, search]);

  const saveName = () => {
    const trimmed = draftName.trim();
    if (trimmed) onChangeUserName(trimmed);
    setEditingName(false);
  };

  return (
    <main className="safe-top-lg safe-bottom-page mx-auto w-full max-w-2xl px-6">
      {/* Saudação */}
      <section className="mb-7">
        <div className="mb-5 flex items-center gap-2.5 md:hidden">
          <AppLogo size="sm" />
          <span className="font-serif text-base font-semibold tracking-tight text-brand-ink">
            Estante Virtual
          </span>
        </div>

        <div className="flex items-center gap-2">
          {editingName ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                saveName();
              }}
              className="flex items-center gap-2"
            >
              <span className="text-sm font-medium text-brand-muted">Olá,</span>
              <input
                autoFocus
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                onBlur={saveName}
                maxLength={24}
                className="w-40 rounded-lg border border-brand-pale bg-brand-white px-2.5 py-1 text-sm font-semibold text-brand-ink outline-none focus:border-brand-navy"
              />
              <button
                type="submit"
                aria-label="Salvar nome"
                className="btn-press flex h-7 w-7 items-center justify-center rounded-full bg-brand-mint text-brand-ink"
              >
                <Check className="h-3.5 w-3.5" />
              </button>
            </form>
          ) : (
            <button
              onClick={() => {
                setDraftName(userName);
                setEditingName(true);
              }}
              className="btn-press group flex items-center gap-1.5 text-sm font-medium text-brand-muted hover:text-brand-ink"
              title="Editar nome"
            >
              <span>Olá, {userName}</span>
              <Pencil className="h-3 w-3 opacity-50 transition group-hover:opacity-100" />
            </button>
          )}
        </div>

        <h1 className="mt-2 font-serif text-3xl font-semibold tracking-tight text-brand-ink md:text-4xl">
          O que vamos ler hoje?
        </h1>
      </section>

      {/* Search de livros */}
      <section className="relative mb-9">
        <div className="flex items-center gap-2.5 rounded-full border border-brand-pale/80 bg-brand-white px-4 py-3.5 shadow-card focus-within:border-brand-navy">
          <Search className="h-4 w-4 shrink-0 text-brand-mid" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar livro ou autor..."
            className="w-full bg-transparent text-sm text-brand-ink placeholder:text-brand-mid outline-none"
          />
          {search && (
            <button
              onClick={() => setSearch('')}
              aria-label="Limpar busca"
              className="btn-press text-brand-mid hover:text-brand-ink"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {search.trim() && (
          <div className="animate-card-enter mt-3 space-y-2 rounded-2xl border border-brand-pale/70 bg-brand-white p-2 shadow-soft">
            {filteredBooks.length === 0 ? (
              <p className="px-3 py-4 text-center text-sm text-brand-muted">
                Nenhum livro encontrado para "{search}".
              </p>
            ) : (
              filteredBooks.map((book) => (
                <button
                  key={book.id}
                  onClick={() => onOpenBook(book.id)}
                  className="btn-press flex w-full items-center gap-3 rounded-xl p-2 text-left hover:bg-brand-cream/70"
                >
                  <div className="w-11 shrink-0">
                    <BookCover
                      title={book.title}
                      coverUrl={covers[book.id]}
                      className="rounded-lg"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-brand-ink">
                      {book.title}
                    </p>
                    <p className="truncate text-xs text-brand-muted">
                      {book.author} • {book.progress}%
                    </p>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-brand-mid" />
                </button>
              ))
            )}
          </div>
        )}
      </section>

      {/* Último livro lido */}
      <section>
        <div className="mb-3.5 flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-brand-muted">
            Último livro lido
          </h2>
          {books.length > 0 && (
            <button
              onClick={onGoToLibrary}
              className="btn-press text-xs font-medium text-brand-slate hover:text-brand-ink"
            >
              Ver todos
            </button>
          )}
        </div>

        {lastBook ? (
          <div className="animate-card-enter flex gap-4 rounded-3xl border border-brand-pale/60 bg-brand-cream p-5 shadow-card sm:items-center sm:gap-6">
            <button
              onClick={() => onOpenBook(lastBook.id)}
              className="card-lift group w-28 shrink-0 sm:w-32"
            >
              <BookCover
                title={lastBook.title}
                author={lastBook.author}
                coverUrl={covers[lastBook.id]}
              />
            </button>

            <div className="flex min-w-0 flex-1 flex-col justify-between py-0.5">
              <div>
                <h3 className="font-serif text-lg font-semibold leading-snug text-brand-ink line-clamp-2 sm:text-xl">
                  {lastBook.title}
                </h3>
                <p className="mt-1 truncate text-xs text-brand-slate sm:text-sm">
                  {lastBook.author}
                </p>
              </div>

              <div className="mt-4">
                <div className="mb-1.5 flex items-center justify-between text-xs font-medium">
                  <span className="text-brand-muted">Progresso</span>
                  <span className="font-semibold text-brand-ink">
                    {lastBook.progress}% concluído
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-brand-white">
                  <div
                    className="h-full rounded-full bg-brand-mint transition-all duration-300"
                    style={{ width: `${Math.max(lastBook.progress, 2)}%` }}
                  />
                </div>

                <button
                  onClick={() => onOpenBook(lastBook.id)}
                  className="btn-press mt-4 inline-flex w-full items-center justify-center gap-2 rounded-full bg-brand-navy px-5 py-3 text-sm font-semibold text-brand-white hover:bg-brand-ink sm:w-auto"
                >
                  Continuar
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="animate-card-enter flex flex-col items-center rounded-3xl border border-dashed border-brand-pale bg-brand-white/70 px-6 py-12 text-center">
            <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-brand-cream text-brand-navy">
              <BookOpen className="h-5 w-5" />
            </span>
            <p className="text-sm font-semibold text-brand-ink">
              Sua estante ainda está vazia
            </p>
            <p className="mt-1 max-w-xs text-xs text-brand-muted">
              Adicione seu primeiro arquivo EPUB na aba Meus Livros para começar a ler.
            </p>
            <button
              onClick={onGoToLibrary}
              className="btn-press mt-5 rounded-full bg-brand-navy px-6 py-2.5 text-sm font-semibold text-brand-white hover:bg-brand-ink"
            >
              Ir para Meus Livros
            </button>
          </div>
        )}
      </section>
    </main>
  );
}