interface LoadingScreenProps {
  message?: string;
}

export function LoadingScreen({
  message = 'Carregando sua estante...',
}: LoadingScreenProps) {
  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-brand-bg px-6 text-brand-ink">
      <div className="animate-book-float mb-2">
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 512 512"
          className="h-28 w-28"
          aria-hidden="true"
        >
          {/* Livro inferior */}
          <path
            d="M 84,256 C 54,263 54,298 84,305 L 234,372 L 449,295 C 424,285 427,255 447,246 L 234,323 Z"
            fill="#FFFFFF"
            stroke="#0A0A0A"
            strokeWidth="14"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M 234,323 C 204,330 204,365 234,372"
            fill="none"
            stroke="#0A0A0A"
            strokeWidth="14"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Livro superior */}
          <path
            d="M 84,207 C 54,214 54,249 84,256 L 234,323 L 447,246 C 424,236 427,206 452,197 L 234,274 Z"
            fill="#FFFFFF"
            stroke="#0A0A0A"
            strokeWidth="14"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M 234,274 C 204,281 204,316 234,323"
            fill="none"
            stroke="#0A0A0A"
            strokeWidth="14"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Capa superior */}
          <path
            d="M 84,207 L 296,140 L 452,197 L 234,274 Z"
            fill="#0A0A0A"
            stroke="#0A0A0A"
            strokeWidth="14"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>

      <h1 className="font-serif text-xl font-semibold tracking-tight text-brand-ink">
        Estante Virtual
      </h1>

      <div className="mt-5 h-1.5 w-40 overflow-hidden rounded-full bg-brand-pale/75">
        <div className="animate-loading-sweep h-full w-2/5 rounded-full bg-brand-navy" />
      </div>

      <p className="mt-3 text-xs font-medium text-brand-muted">{message}</p>
    </div>
  );
}