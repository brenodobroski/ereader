import { BookOpen, Download, Home, Settings } from 'lucide-react';
import { AppLogo } from './AppLogo';
import type { PageRoute } from '../types';

interface BottomNavProps {
  activePage: PageRoute;
  onNavigate: (page: PageRoute) => void;
  canInstall: boolean;
  onInstall: () => void;
}

const NAV_ITEMS: { id: PageRoute; label: string; icon: typeof Home }[] = [
  { id: 'home', label: 'Início', icon: Home },
  { id: 'library', label: 'Meus Livros', icon: BookOpen },
  { id: 'settings', label: 'Configurações', icon: Settings },
];

export function BottomNav({
  activePage,
  onNavigate,
  canInstall,
  onInstall,
}: BottomNavProps) {
  return (
    <>
      {/* Web: barra superior compacta com logo Estante Virtual */}
      <header className="sticky top-0 z-30 hidden border-b border-brand-cream bg-brand-bg/90 backdrop-blur-md md:block">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-3.5">
          <button
            onClick={() => onNavigate('home')}
            className="btn-press flex items-center gap-3 text-left"
          >
            <AppLogo size="sm" />
            <span className="font-serif text-lg font-semibold tracking-tight text-brand-ink">
              Estante Virtual
            </span>
          </button>

          <div className="flex items-center gap-3">
            <nav className="flex items-center gap-1 rounded-full border border-brand-pale/70 bg-brand-white p-1 shadow-card">
              {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
                const active = activePage === id;
                return (
                  <button
                    key={id}
                    onClick={() => onNavigate(id)}
                    className={`btn-press flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium ${
                      active
                        ? 'animate-pill-pop bg-brand-navy text-brand-white'
                        : 'text-brand-slate hover:bg-brand-cream/70 hover:text-brand-ink'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </nav>

            {canInstall && (
              <button
                onClick={onInstall}
                className="btn-press inline-flex items-center gap-1.5 rounded-full bg-brand-mint/70 px-4 py-2 text-xs font-semibold text-brand-ink hover:bg-brand-mint"
              >
                <Download className="h-3.5 w-3.5" />
                Instalar app
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Mobile: barra fixa inferior animada */}
      <nav
        aria-label="Navegação principal"
        className="safe-bottom-bar fixed bottom-0 left-0 right-0 z-30 border-t border-brand-pale/70 bg-brand-white/95 backdrop-blur-md md:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-3 px-4 pt-2.5">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activePage === id;
            return (
              <button
                key={id}
                onClick={() => onNavigate(id)}
                className="btn-press flex flex-col items-center justify-center gap-1 rounded-2xl py-1"
              >
                <span
                  key={active ? `${id}-active` : `${id}-idle`}
                  className={`flex h-8 w-14 items-center justify-center rounded-full transition-colors ${
                    active
                      ? 'animate-pill-pop bg-brand-mint/50 text-brand-ink'
                      : 'bg-transparent text-brand-mid'
                  }`}
                >
                  <Icon className="h-5 w-5" strokeWidth={active ? 2.2 : 1.9} />
                </span>
                <span
                  className={`text-[11px] font-medium transition-colors ${
                    active ? 'text-brand-ink' : 'text-brand-muted'
                  }`}
                >
                  {label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}