import { COVER_FALLBACK_COLORS } from '../lib/defaults';

interface BookCoverProps {
  title: string;
  author?: string;
  coverUrl?: string | null;
  className?: string;
}

function pickColor(title: string): string {
  let hash = 0;
  for (let i = 0; i < title.length; i++) {
    hash = title.charCodeAt(i) + ((hash << 5) - hash);
  }
  return COVER_FALLBACK_COLORS[Math.abs(hash) % COVER_FALLBACK_COLORS.length];
}

export function BookCover({ title, author, coverUrl, className = '' }: BookCoverProps) {
  if (coverUrl) {
    return (
      <div
        className={`relative aspect-[2/3] w-full overflow-hidden rounded-2xl bg-brand-cream shadow-card ring-1 ring-brand-pale/60 ${className}`}
      >
        <img
          src={coverUrl}
          alt={title}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          loading="lazy"
        />
      </div>
    );
  }

  const bg = pickColor(title);

  return (
    <div
      style={{ backgroundColor: bg }}
      className={`relative flex aspect-[2/3] w-full flex-col justify-between overflow-hidden rounded-2xl p-3.5 text-brand-bg shadow-card ${className}`}
    >
      <div className="h-1 w-8 rounded-full bg-brand-mint/90" />
      <div>
        <p className="font-serif text-sm font-semibold leading-snug line-clamp-3">
          {title}
        </p>
        {author && (
          <p className="mt-1.5 text-[11px] text-brand-bg/75 line-clamp-1">{author}</p>
        )}
      </div>
      <div className="h-px w-full bg-brand-bg/15" />
    </div>
  );
}