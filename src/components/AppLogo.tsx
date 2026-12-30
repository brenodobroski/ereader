interface AppLogoProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES = {
  sm: 'h-9 w-9 rounded-xl p-1.5',
  md: 'h-11 w-11 rounded-2xl p-2',
  lg: 'h-16 w-16 rounded-3xl p-3',
} as const;

export function AppLogo({ size = 'sm', className = '' }: AppLogoProps) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center border border-brand-pale/70 bg-brand-white shadow-card ${SIZE_CLASSES[size]} ${className}`}
    >
      <img
        src="/logo.png"
        alt="Estante Virtual"
        className="h-full w-full object-contain mix-blend-multiply"
        draggable={false}
      />
    </span>
  );
}