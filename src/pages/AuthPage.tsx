import { useState } from 'react';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { AppLogo } from '../components/AppLogo';
import { supabase } from '../lib/supabase';

function translateAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('invalid login credentials')) {
    return 'E-mail ou senha incorretos.';
  }
  if (lower.includes('user already registered')) {
    return 'Este e-mail já está cadastrado.';
  }
  if (lower.includes('password should be at least')) {
    return 'A senha precisa ter pelo menos 6 caracteres.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Confirme seu e-mail antes de entrar (verifique sua caixa de entrada).';
  }
  return message || 'Não foi possível concluir. Tente novamente.';
}

export function AuthPage() {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);

    try {
      if (mode === 'login') {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signInError) setError(translateAuthError(signInError.message));
      } else {
        const cleanName = name.trim() || 'Leitor';
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { name: cleanName },
          },
        });

        if (signUpError) {
          setError(translateAuthError(signUpError.message));
        } else if (!data.session) {
          setInfo(
            'Conta criada! Enviamos um link de confirmação para o seu e-mail. Confirme e depois faça login.'
          );
          setMode('login');
        }
      }
    } catch {
      setError('Erro de conexão. Verifique sua internet.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="animate-page-enter safe-top-lg safe-bottom-sheet flex min-h-[100dvh] items-center justify-center bg-brand-bg px-6 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <AppLogo size="lg" className="mb-4" />
          <h1 className="font-serif text-3xl font-semibold tracking-tight text-brand-ink">
            Estante Virtual
          </h1>
          <p className="mt-1.5 text-sm text-brand-muted">
            Sua biblioteca pessoal sincronizada em qualquer tela.
          </p>
        </div>

        <div className="rounded-3xl border border-brand-pale/70 bg-brand-white p-6 shadow-card">
          {/* Seletor Entrar / Criar conta */}
          <div className="mb-6 grid grid-cols-2 rounded-full bg-brand-cream p-1">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`btn-press rounded-full py-2 text-sm font-semibold ${
                mode === 'login'
                  ? 'bg-brand-navy text-brand-white'
                  : 'text-brand-slate hover:text-brand-ink'
              }`}
            >
              Entrar
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setError(null);
                setInfo(null);
              }}
              className={`btn-press rounded-full py-2 text-sm font-semibold ${
                mode === 'signup'
                  ? 'bg-brand-navy text-brand-white'
                  : 'text-brand-slate hover:text-brand-ink'
              }`}
            >
              Criar conta
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'signup' && (
              <div>
                <label className="mb-1.5 block text-xs font-medium text-brand-slate">
                  Seu nome
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Como quer ser chamado?"
                  maxLength={28}
                  className="w-full rounded-xl border border-brand-pale bg-brand-bg/40 px-4 py-3 text-sm text-brand-ink placeholder:text-brand-mid outline-none focus:border-brand-navy"
                />
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-medium text-brand-slate">
                E-mail
              </label>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="voce@email.com"
                className="w-full rounded-xl border border-brand-pale bg-brand-bg/40 px-4 py-3 text-sm text-brand-ink placeholder:text-brand-mid outline-none focus:border-brand-navy"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-brand-slate">
                Senha
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  className="w-full rounded-xl border border-brand-pale bg-brand-bg/40 px-4 py-3 pr-11 text-sm text-brand-ink placeholder:text-brand-mid outline-none focus:border-brand-navy"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label="Mostrar ou ocultar senha"
                  className="btn-press absolute right-3 top-1/2 -translate-y-1/2 text-brand-mid hover:text-brand-ink"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            {error && (
              <div className="rounded-xl bg-brand-red-tint px-3.5 py-2.5 text-xs font-medium text-brand-red-deep">
                {error}
              </div>
            )}

            {info && (
              <div className="rounded-xl bg-brand-mint/30 px-3.5 py-2.5 text-xs font-medium text-brand-ink">
                {info}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="btn-press mt-2 flex w-full items-center justify-center gap-2 rounded-full bg-brand-navy py-3.5 text-sm font-semibold text-brand-white hover:bg-brand-ink disabled:bg-brand-light"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {mode === 'login' ? 'Entrando...' : 'Criando conta...'}
                </>
              ) : mode === 'login' ? (
                'Entrar'
              ) : (
                'Criar conta'
              )}
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}