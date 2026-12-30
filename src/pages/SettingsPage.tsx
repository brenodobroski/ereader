import { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  LogOut,
  Plus,
  Save,
  Share,
  Smartphone,
  Trash2,
  User,
} from 'lucide-react';
import { ReadingStyleControls } from '../components/ReadingStyleControls';
import type { InstallPromptState } from '../hooks/useInstallPrompt';
import { getFontCss } from '../lib/defaults';
import type { ReadingProfile, ReadingStyle } from '../types';

interface SettingsPageProps {
  userEmail: string;
  profiles: ReadingProfile[];
  defaultProfileId: string;
  installState: InstallPromptState;
  onSaveProfile: (
    name: string,
    style: ReadingStyle,
    existingId?: string
  ) => Promise<ReadingProfile | null>;
  onDeleteProfile: (profileId: string) => void;
  onSetDefaultProfile: (profileId: string) => void;
  onApplyProfileToAllBooks: (profileId: string) => void;
  onSignOut: () => void;
}

function extractStyle(profile: ReadingProfile): ReadingStyle {
  return {
    fontFamily: profile.fontFamily,
    fontSize: profile.fontSize,
    lineHeight: profile.lineHeight,
    paragraphSpacing: profile.paragraphSpacing,
    marginX: profile.marginX,
    textAlign: profile.textAlign,
    bgColor: profile.bgColor,
    textColor: profile.textColor,
    themeName: profile.themeName,
    readingMode: profile.readingMode,
    pageAnimation: profile.pageAnimation,
  };
}

export function SettingsPage({
  userEmail,
  profiles,
  defaultProfileId,
  installState,
  onSaveProfile,
  onDeleteProfile,
  onSetDefaultProfile,
  onApplyProfileToAllBooks,
  onSignOut,
}: SettingsPageProps) {
  const defaultProfile =
    profiles.find((p) => p.id === defaultProfileId) ?? profiles[0];

  const [view, setView] = useState<'menu' | 'profiles'>('menu');
  const [editingId, setEditingId] = useState<string>(defaultProfile.id);
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [draftName, setDraftName] = useState<string>(defaultProfile.name);
  const [draftStyle, setDraftStyle] = useState<ReadingStyle>(() =>
    extractStyle(defaultProfile)
  );
  const [showInstallTip, setShowInstallTip] = useState(false);

  // Botão Voltar do Android volta da sub-tela Perfis de Leitura para Configurações
  useEffect(() => {
    const handleBack = (e: Event) => {
      if (view === 'profiles') {
        e.preventDefault();
        setView('menu');
      } else if (showInstallTip) {
        e.preventDefault();
        setShowInstallTip(false);
      }
    };
    window.addEventListener('estante:back', handleBack);
    return () => window.removeEventListener('estante:back', handleBack);
  }, [view, showInstallTip]);

  const selectProfileToEdit = (profile: ReadingProfile) => {
    setIsCreatingNew(false);
    setEditingId(profile.id);
    setDraftName(profile.name);
    setDraftStyle(extractStyle(profile));
  };

  const startCreatingProfile = () => {
    setIsCreatingNew(true);
    setDraftName(`Estilo ${profiles.length + 1}`);
    setDraftStyle(extractStyle(defaultProfile));
  };

  const handleUpdateStyle = (patch: Partial<ReadingStyle>) => {
    setDraftStyle((prev) => ({ ...prev, ...patch }));
  };

  const handleSaveCurrent = async () => {
    const cleanName = draftName.trim() || 'Meu Estilo';
    const saved = await onSaveProfile(
      cleanName,
      draftStyle,
      isCreatingNew ? undefined : editingId
    );
    if (saved) selectProfileToEdit(saved);
  };

  const handleDuplicateAsNew = async () => {
    const currentName = profiles.find((p) => p.id === editingId)?.name;
    const cleanName =
      draftName.trim() && draftName.trim() !== currentName
        ? draftName.trim()
        : `Estilo ${profiles.length + 1}`;
    const created = await onSaveProfile(cleanName, draftStyle);
    if (created) selectProfileToEdit(created);
  };

  const handleInstallClick = async () => {
    if (installState.canInstall) {
      await installState.promptInstall();
      return;
    }
    setShowInstallTip((prev) => !prev);
  };

  // ===== Sub-tela: Perfis de Leitura =====
  if (view === 'profiles') {
    return (
      <main
        key="profiles-view"
        className="animate-page-enter safe-top safe-bottom-page mx-auto w-full max-w-4xl px-6"
      >
        <button
          onClick={() => setView('menu')}
          className="btn-press mb-4 inline-flex items-center gap-1 rounded-full bg-brand-cream px-3.5 py-2 text-xs font-semibold text-brand-ink hover:bg-brand-pale/60"
        >
          <ChevronLeft className="h-4 w-4" />
          Voltar para Configurações
        </button>

        <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-serif text-2xl font-semibold tracking-tight text-brand-ink md:text-3xl">
              Perfis de Leitura
            </h1>
            <p className="mt-1 text-sm text-brand-muted">
              Crie, personalize e aplique estilos em qualquer livro.
            </p>
          </div>
          <button
            onClick={startCreatingProfile}
            className="btn-press inline-flex shrink-0 items-center gap-1.5 rounded-full bg-brand-navy px-4 py-2.5 text-xs font-semibold text-brand-white shadow-card hover:bg-brand-ink"
          >
            <Plus className="h-4 w-4" />
            Novo perfil
          </button>
        </header>

        {/* Perfis salvos */}
        <section className="mb-6">
          <h2 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-brand-muted">
            Perfis salvos
          </h2>

          <div className="no-scrollbar flex gap-2.5 overflow-x-auto pb-1">
            {profiles.map((profile) => {
              const isEditing = !isCreatingNew && profile.id === editingId;
              const isDefault = profile.id === defaultProfileId;
              return (
                <button
                  key={profile.id}
                  onClick={() => selectProfileToEdit(profile)}
                  className={`btn-press flex shrink-0 items-center gap-3 rounded-2xl border px-3.5 py-2.5 text-left ${
                    isEditing
                      ? 'border-brand-navy bg-brand-white shadow-card'
                      : 'border-brand-pale/70 bg-brand-cream/70 hover:bg-brand-white'
                  }`}
                >
                  <span
                    style={{
                      backgroundColor: profile.bgColor,
                      color: profile.textColor,
                      fontFamily: getFontCss(profile.fontFamily),
                    }}
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-brand-pale/60 text-sm font-semibold"
                  >
                    Aa
                  </span>
                  <div>
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-brand-ink">
                      {profile.name}
                      {isDefault && (
                        <span className="rounded-full bg-brand-mint/55 px-1.5 py-0.5 text-[10px] font-semibold text-brand-ink">
                          Padrão
                        </span>
                      )}
                    </p>
                    <p className="text-[11px] text-brand-muted">
                      {profile.readingMode === 'scrolled' ? 'Vertical' : 'Paginado'} •{' '}
                      {profile.fontSize}px
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Pré-visualização ao vivo */}
          <section className="lg:col-span-6">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-brand-muted">
                Pré-visualização
              </p>
              <span className="rounded-full bg-brand-cream px-2.5 py-0.5 text-[11px] font-medium text-brand-slate">
                {draftStyle.readingMode === 'scrolled'
                  ? 'Rolagem vertical'
                  : `Paginado • ${
                      draftStyle.pageAnimation === 'page'
                        ? 'Folha'
                        : draftStyle.pageAnimation === 'fade'
                          ? 'Suave'
                          : 'Instantâneo'
                    }`}
              </span>
            </div>

            <div
              style={{
                backgroundColor: draftStyle.bgColor,
                color: draftStyle.textColor,
                fontFamily: getFontCss(draftStyle.fontFamily),
                paddingLeft: `${draftStyle.marginX}px`,
                paddingRight: `${draftStyle.marginX}px`,
              }}
              className={`rounded-3xl border border-brand-pale/80 py-7 shadow-card transition-colors duration-200 ${
                draftStyle.readingMode === 'scrolled'
                  ? 'max-h-[300px] overflow-y-auto'
                  : 'min-h-[260px]'
              }`}
            >
              <p
                style={{
                  fontSize: `${Math.max(11, draftStyle.fontSize * 0.65)}px`,
                  opacity: 0.6,
                }}
                className="mb-3 uppercase tracking-widest"
              >
                Capítulo I
              </p>
              <p
                style={{
                  fontSize: `${draftStyle.fontSize}px`,
                  lineHeight: draftStyle.lineHeight,
                  textAlign: draftStyle.textAlign,
                  marginBottom: `${draftStyle.paragraphSpacing}em`,
                }}
              >
                Era uma tarde tranquila quando abriu o livro pela primeira vez. A luz
                entrava inclinada pela janela, desenhando linhas suaves sobre a mesa.
              </p>
              <p
                style={{
                  fontSize: `${draftStyle.fontSize}px`,
                  lineHeight: draftStyle.lineHeight,
                  textAlign: draftStyle.textAlign,
                  marginBottom:
                    draftStyle.readingMode === 'scrolled'
                      ? `${draftStyle.paragraphSpacing}em`
                      : 0,
                }}
              >
                Cada ajuste de fonte, cor e espaçamento muda o ritmo da leitura até
                que a página desapareça e reste apenas a história.
              </p>
              {draftStyle.readingMode === 'scrolled' && (
                <p
                  style={{
                    fontSize: `${draftStyle.fontSize}px`,
                    lineHeight: draftStyle.lineHeight,
                    textAlign: draftStyle.textAlign,
                  }}
                >
                  No modo vertical você desliza continuamente pelo capítulo sem precisar
                  virar páginas laterais.
                </p>
              )}
            </div>

            {!isCreatingNew && (
              <div className="mt-3 flex flex-wrap gap-2">
                {editingId !== defaultProfileId && (
                  <button
                    onClick={() => onSetDefaultProfile(editingId)}
                    className="btn-press inline-flex items-center gap-1.5 rounded-full bg-brand-mint/55 px-4 py-2 text-xs font-semibold text-brand-ink hover:bg-brand-mint"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Definir como padrão
                  </button>
                )}
                <button
                  onClick={() => onApplyProfileToAllBooks(editingId)}
                  className="btn-press rounded-full border border-brand-pale bg-brand-white px-4 py-2 text-xs font-semibold text-brand-slate hover:text-brand-ink"
                >
                  Aplicar em todos os livros
                </button>
                {profiles.length > 1 && (
                  <button
                    onClick={() => {
                      const next = profiles.find((p) => p.id !== editingId);
                      onDeleteProfile(editingId);
                      if (next) selectProfileToEdit(next);
                    }}
                    className="btn-press inline-flex items-center gap-1 rounded-full bg-brand-red-tint px-3.5 py-2 text-xs font-semibold text-brand-red-deep hover:bg-brand-red/15"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Excluir
                  </button>
                )}
              </div>
            )}
          </section>

          {/* Controles */}
          <section className="rounded-3xl border border-brand-pale/60 bg-brand-cream/70 p-6 lg:col-span-6">
            {isCreatingNew && (
              <div className="mb-4 rounded-xl bg-brand-mint/30 px-3.5 py-2 text-xs font-medium text-brand-ink">
                Criando novo perfil de leitura
              </div>
            )}

            <div className="mb-4">
              <label className="mb-1.5 block text-xs font-medium text-brand-slate">
                Nome do perfil
              </label>
              <input
                type="text"
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                maxLength={28}
                placeholder="Ex.: Leitura Noturna"
                className="w-full rounded-xl border border-brand-pale bg-brand-white px-3.5 py-2.5 text-sm font-medium text-brand-ink outline-none focus:border-brand-navy"
              />
            </div>

            <ReadingStyleControls style={draftStyle} onChange={handleUpdateStyle} />

            {isCreatingNew ? (
              <div className="mt-6 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <button
                  onClick={handleSaveCurrent}
                  className="btn-press inline-flex items-center justify-center gap-2 rounded-full bg-brand-navy px-4 py-3 text-sm font-semibold text-brand-white hover:bg-brand-ink"
                >
                  <Plus className="h-4 w-4" />
                  Criar perfil
                </button>
                <button
                  onClick={() => selectProfileToEdit(defaultProfile)}
                  className="btn-press inline-flex items-center justify-center gap-2 rounded-full border border-brand-pale bg-brand-white px-4 py-3 text-sm font-semibold text-brand-slate hover:text-brand-ink"
                >
                  Cancelar
                </button>
              </div>
            ) : (
              <div className="mt-6 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <button
                  onClick={handleSaveCurrent}
                  className="btn-press inline-flex items-center justify-center gap-2 rounded-full bg-brand-navy px-4 py-3 text-sm font-semibold text-brand-white hover:bg-brand-ink"
                >
                  <Save className="h-4 w-4" />
                  Salvar perfil
                </button>
                <button
                  onClick={handleDuplicateAsNew}
                  className="btn-press inline-flex items-center justify-center gap-2 rounded-full border border-brand-navy bg-brand-white px-4 py-3 text-sm font-semibold text-brand-navy hover:bg-brand-cream"
                >
                  <Plus className="h-4 w-4" />
                  Criar novo
                </button>
              </div>
            )}
          </section>
        </div>
      </main>
    );
  }

  // ===== Tela principal: Configurações =====
  return (
    <main
      key="menu-view"
      className="animate-page-enter safe-top safe-bottom-page mx-auto flex min-h-[calc(100dvh-5rem)] w-full max-w-2xl flex-col px-6 md:min-h-[calc(100dvh-6rem)]"
    >
      <header className="mb-6">
        <h1 className="font-serif text-2xl font-semibold tracking-tight text-brand-ink md:text-3xl">
          Configurações
        </h1>
        <p className="mt-1 text-sm text-brand-muted">
          Sua conta, perfis de leitura e opções do aplicativo.
        </p>
      </header>

      {/* Topo: Sua conta */}
      <section className="mb-6">
        <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-brand-muted">
          Sua conta
        </h2>
        <div className="flex items-center gap-3.5 rounded-2xl border border-brand-pale/70 bg-brand-white px-4 py-4 shadow-card">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-cream text-brand-navy">
            <User className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-medium text-brand-muted">Conectado como</p>
            <p className="truncate text-sm font-semibold text-brand-ink">
              {userEmail}
            </p>
          </div>
        </div>
      </section>

      {/* Meio: Perfis de Leitura */}
      <section className="mb-8">
        <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-brand-muted">
          Leitura
        </h2>
        <button
          onClick={() => {
            selectProfileToEdit(defaultProfile);
            setView('profiles');
          }}
          className="btn-press flex w-full items-center justify-between gap-3 rounded-2xl border border-brand-pale/70 bg-brand-white px-4 py-4 text-left shadow-card hover:border-brand-mid"
        >
          <div className="flex min-w-0 items-center gap-3.5">
            <span
              style={{
                backgroundColor: defaultProfile.bgColor,
                color: defaultProfile.textColor,
                fontFamily: getFontCss(defaultProfile.fontFamily),
              }}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-brand-pale/80 text-base font-semibold"
            >
              Aa
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-brand-ink">
                Perfis de Leitura
              </p>
              <p className="truncate text-xs text-brand-muted">
                {profiles.length} {profiles.length === 1 ? 'perfil' : 'perfis'} • Padrão:{' '}
                {defaultProfile.name}
              </p>
            </div>
          </div>
          <ChevronRight className="h-5 w-5 shrink-0 text-brand-mid" />
        </button>
      </section>

      {/* Lá embaixo: Instalar app + Sair */}
      <section className="mt-auto space-y-3 pt-6">
        {installState.isInstalled ? (
          <div className="flex items-center justify-center gap-2 rounded-2xl border border-brand-mint/70 bg-brand-mint/20 px-4 py-3 text-xs font-semibold text-brand-ink">
            <CheckCircle2 className="h-4 w-4 text-brand-navy" />
            Estante Virtual já está instalado neste dispositivo
          </div>
        ) : (
          <div>
            <button
              onClick={() => {
                void handleInstallClick();
              }}
              className="btn-press flex w-full items-center justify-center gap-2 rounded-2xl border border-brand-mint bg-brand-mint/35 px-4 py-3.5 text-sm font-semibold text-brand-ink hover:bg-brand-mint/55"
            >
              {installState.canInstall ? (
                <Download className="h-4 w-4" />
              ) : (
                <Smartphone className="h-4 w-4" />
              )}
              Instalar Estante Virtual
            </button>

            {showInstallTip && !installState.canInstall && (
              <div className="animate-card-enter mt-2 rounded-2xl border border-brand-pale/70 bg-brand-white px-4 py-3 text-xs text-brand-slate shadow-card">
                {installState.isIos ? (
                  <p className="flex flex-wrap items-center gap-1">
                    No Safari, toque em <Share className="inline h-3.5 w-3.5" /> e
                    escolha <strong>Adicionar à Tela de Início</strong>.
                  </p>
                ) : (
                  <p>
                    No menu do navegador (⋮), toque em{' '}
                    <strong>Instalar aplicativo</strong> ou{' '}
                    <strong>Adicionar à tela inicial</strong>. No computador, clique
                    no ícone de instalação na barra de endereço (disponível em build
                    de produção ou HTTPS).
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        <button
          onClick={onSignOut}
          className="btn-press flex w-full items-center justify-center gap-2 rounded-2xl bg-brand-red-tint px-4 py-3.5 text-sm font-semibold text-brand-red-deep hover:bg-brand-red/15"
        >
          <LogOut className="h-4 w-4" />
          Sair da conta
        </button>
      </section>
    </main>
  );
}