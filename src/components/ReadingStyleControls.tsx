import {
  AlignJustify,
  AlignLeft,
  BookOpen,
  Minus,
  MoveVertical,
  Plus,
  Sparkles,
} from 'lucide-react';
import { FONT_OPTIONS, READER_THEMES } from '../lib/defaults';
import type { PageAnimation, ReadingStyle } from '../types';

interface ReadingStyleControlsProps {
  style: ReadingStyle;
  onChange: (patch: Partial<ReadingStyle>) => void;
  compact?: boolean;
}

const ANIMATION_OPTIONS: { id: PageAnimation; label: string }[] = [
  { id: 'page', label: 'Folha' },
  { id: 'fade', label: 'Suave' },
  { id: 'none', label: 'Nenhuma' },
];

export function ReadingStyleControls({
  style,
  onChange,
  compact = false,
}: ReadingStyleControlsProps) {
  const gap = compact ? 'space-y-4' : 'space-y-5';

  return (
    <div className={gap}>
      {/* Modo de leitura: Paginado ou Rolagem Vertical */}
      <div>
        <span className="mb-2 block text-xs font-medium text-brand-slate">
          Modo de leitura
        </span>
        <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-brand-pale bg-brand-white p-1">
          <button
            type="button"
            onClick={() => onChange({ readingMode: 'paginated' })}
            className={`btn-press flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-semibold ${
              style.readingMode === 'paginated'
                ? 'bg-brand-navy text-brand-white'
                : 'text-brand-slate hover:bg-brand-cream/70'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            Paginado
          </button>
          <button
            type="button"
            onClick={() => onChange({ readingMode: 'scrolled' })}
            className={`btn-press flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-semibold ${
              style.readingMode === 'scrolled'
                ? 'bg-brand-navy text-brand-white'
                : 'text-brand-slate hover:bg-brand-cream/70'
            }`}
          >
            <MoveVertical className="h-3.5 w-3.5" />
            Vertical
          </button>
        </div>
      </div>

      {/* Estilo da animação de troca (apenas no modo Paginado) */}
      {style.readingMode === 'paginated' && (
        <div>
          <span className="mb-2 flex items-center gap-1.5 text-xs font-medium text-brand-slate">
            <Sparkles className="h-3.5 w-3.5" />
            Animação ao virar página
          </span>
          <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-brand-pale bg-brand-white p-1">
            {ANIMATION_OPTIONS.map((opt) => {
              const selected = style.pageAnimation === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChange({ pageAnimation: opt.id })}
                  className={`btn-press rounded-xl py-2 text-xs font-semibold ${
                    selected
                      ? 'bg-brand-mint/70 text-brand-ink'
                      : 'text-brand-slate hover:bg-brand-cream/70'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Tema / Cor de fundo */}
      <div>
        <span className="mb-2 block text-xs font-medium text-brand-slate">
          Cor de fundo
        </span>
        <div className="grid grid-cols-5 gap-2">
          {READER_THEMES.map((theme) => {
            const selected =
              style.bgColor.toLowerCase() === theme.bgColor.toLowerCase();
            return (
              <button
                key={theme.id}
                type="button"
                onClick={() =>
                  onChange({
                    bgColor: theme.bgColor,
                    textColor: theme.textColor,
                    themeName: theme.label,
                  })
                }
                className="btn-press flex flex-col items-center gap-1.5"
              >
                <span
                  style={{ backgroundColor: theme.bgColor, color: theme.textColor }}
                  className={`flex h-11 w-full items-center justify-center rounded-xl text-xs font-semibold transition ${
                    selected
                      ? 'ring-2 ring-brand-navy ring-offset-2 ring-offset-brand-bg'
                      : 'border border-brand-pale'
                  }`}
                >
                  Aa
                </span>
                <span
                  className={`text-[11px] ${
                    selected ? 'font-semibold text-brand-ink' : 'text-brand-muted'
                  }`}
                >
                  {theme.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Fonte */}
      <div>
        <span className="mb-2 block text-xs font-medium text-brand-slate">Fonte</span>
        <div className="grid grid-cols-4 gap-2">
          {FONT_OPTIONS.map((font) => {
            const selected = style.fontFamily === font.key;
            return (
              <button
                key={font.key}
                type="button"
                onClick={() => onChange({ fontFamily: font.key })}
                className={`btn-press flex flex-col items-center justify-center rounded-xl border py-2.5 ${
                  selected
                    ? 'border-brand-navy bg-brand-navy text-brand-white'
                    : 'border-brand-pale bg-brand-white text-brand-ink hover:bg-brand-cream/60'
                }`}
              >
                <span style={{ fontFamily: font.css }} className="text-base font-medium">
                  {font.sample}
                </span>
                <span className="mt-0.5 text-[11px] opacity-85">{font.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Tamanho da fonte */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <span className="block text-xs font-medium text-brand-slate">
            Tamanho do texto
          </span>
          <span className="text-xs text-brand-muted">{style.fontSize}px</span>
        </div>
        <div className="flex items-center gap-2 rounded-full border border-brand-pale bg-brand-white p-1">
          <button
            type="button"
            onClick={() => onChange({ fontSize: Math.max(13, style.fontSize - 1) })}
            aria-label="Diminuir fonte"
            className="btn-press flex h-9 w-11 items-center justify-center rounded-full text-brand-ink hover:bg-brand-cream"
          >
            <Minus className="h-4 w-4" />
          </button>
          <span className="w-8 text-center text-sm font-semibold text-brand-ink">
            {style.fontSize}
          </span>
          <button
            type="button"
            onClick={() => onChange({ fontSize: Math.min(28, style.fontSize + 1) })}
            aria-label="Aumentar fonte"
            className="btn-press flex h-9 w-11 items-center justify-center rounded-full text-brand-ink hover:bg-brand-cream"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Espaçamento entre linhas */}
      <div>
        <div className="mb-1.5 flex items-center justify-between text-xs">
          <span className="font-medium text-brand-slate">Espaçamento entre linhas</span>
          <span className="font-semibold text-brand-ink">{style.lineHeight.toFixed(2)}</span>
        </div>
        <input
          type="range"
          min={1.2}
          max={2.2}
          step={0.05}
          value={style.lineHeight}
          onChange={(e) => onChange({ lineHeight: Number(e.target.value) })}
          className="reader-slider w-full"
        />
      </div>

      {/* Espaçamento entre parágrafos */}
      <div>
        <div className="mb-1.5 flex items-center justify-between text-xs">
          <span className="font-medium text-brand-slate">Espaço entre parágrafos</span>
          <span className="font-semibold text-brand-ink">
            {style.paragraphSpacing.toFixed(1)}em
          </span>
        </div>
        <input
          type="range"
          min={0.4}
          max={1.8}
          step={0.1}
          value={style.paragraphSpacing}
          onChange={(e) => onChange({ paragraphSpacing: Number(e.target.value) })}
          className="reader-slider w-full"
        />
      </div>

      {/* Margens laterais */}
      <div>
        <div className="mb-1.5 flex items-center justify-between text-xs">
          <span className="font-medium text-brand-slate">Margens laterais</span>
          <span className="font-semibold text-brand-ink">{style.marginX}px</span>
        </div>
        <input
          type="range"
          min={12}
          max={48}
          step={2}
          value={style.marginX}
          onChange={(e) => onChange({ marginX: Number(e.target.value) })}
          className="reader-slider w-full"
        />
      </div>

      {/* Alinhamento */}
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-brand-slate">Alinhamento</span>
        <div className="flex items-center gap-1 rounded-full border border-brand-pale bg-brand-white p-1">
          <button
            type="button"
            onClick={() => onChange({ textAlign: 'left' })}
            className={`btn-press flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium ${
              style.textAlign === 'left'
                ? 'bg-brand-navy text-brand-white'
                : 'text-brand-slate hover:bg-brand-cream'
            }`}
          >
            <AlignLeft className="h-3.5 w-3.5" />
            Esquerda
          </button>
          <button
            type="button"
            onClick={() => onChange({ textAlign: 'justify' })}
            className={`btn-press flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium ${
              style.textAlign === 'justify'
                ? 'bg-brand-navy text-brand-white'
                : 'text-brand-slate hover:bg-brand-cream'
            }`}
          >
            <AlignJustify className="h-3.5 w-3.5" />
            Justificado
          </button>
        </div>
      </div>
    </div>
  );
}