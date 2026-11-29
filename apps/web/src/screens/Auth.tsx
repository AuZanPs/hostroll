import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '../components/Button';
import { Field } from '../components/Field';
import { safeNext, signIn, signUp, useSession } from '../lib/auth-client';

/** Better Auth answers with codes; the person reads a sentence. */
function authError(code: string | undefined): string {
  switch (code) {
    case 'INVALID_EMAIL_OR_PASSWORD':
      return 'Email atau kata sandi salah.';
    case 'USER_ALREADY_EXISTS':
    case 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL':
      return 'Email ini sudah terdaftar. Masuk saja.';
    case 'PASSWORD_TOO_SHORT':
      return 'Kata sandi minimal 8 karakter.';
    case 'INVALID_EMAIL':
      return 'Format email belum benar.';
    default:
      return 'Belum berhasil. Coba lagi sebentar lagi.';
  }
}

export function AuthScreen({ mode }: { mode: 'masuk' | 'daftar' }) {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const session = useSession();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const plan = params.get('paket');
  const next = plan ? `/app/langganan?paket=${encodeURIComponent(plan)}` : safeNext(params.get('next'));

  if (session.data?.user) return <Navigate to={next} replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setPending(true);
    const res =
      mode === 'daftar'
        ? await signUp.email({ name: name.trim() || email.split('@')[0] || 'Pemilik', email, password })
        : await signIn.email({ email, password });
    setPending(false);
    if (res.error) {
      setError(authError(res.error.code));
      return;
    }
    await queryClient.invalidateQueries();
    navigate(next, { replace: true });
  };

  const other = mode === 'daftar' ? 'masuk' : 'daftar';
  const query = params.toString() ? `?${params.toString()}` : '';
  return (
    <main className="mx-auto flex min-h-[calc(100dvh-72px)] max-w-[420px] flex-col justify-center px-6 py-16">
      <h1 className="page-title">{mode === 'daftar' ? 'Buat akun toko' : 'Masuk ke Sorot'}</h1>
      <p className="mt-2 text-muted-foreground">
        {mode === 'daftar'
          ? 'Gratis untuk 2 host. Pindah paket kapan saja.'
          : 'Lanjutkan jadwal dan gaji host kamu.'}
      </p>
      <form onSubmit={submit} className="mt-8 space-y-5" noValidate>
        {mode === 'daftar' ? (
          <Field label="Nama kamu">
            {(id) => (
              <input id={id} className="control" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
            )}
          </Field>
        ) : null}
        <Field label="Email">
          {(id) => (
            <input
              id={id}
              type="email"
              required
              className="control"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          )}
        </Field>
        <Field label="Kata sandi" hint={mode === 'daftar' ? 'Minimal 8 karakter.' : undefined}>
          {(id, describedBy) => (
            <input
              id={id}
              type="password"
              required
              minLength={8}
              className="control"
              aria-describedby={describedBy}
              autoComplete={mode === 'daftar' ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          )}
        </Field>
        {error ? (
          <p className="notice notice--error" role="alert">
            {error}
          </p>
        ) : null}
        <Button type="submit" variant="primary" size="lg" block pending={pending}>
          {mode === 'daftar' ? 'Buat akun' : 'Masuk'}
        </Button>
      </form>
      <p className="mt-6 text-sm text-muted-foreground">
        {mode === 'daftar' ? 'Sudah punya akun? ' : 'Belum punya akun? '}
        <Link to={`/${other}${query}`} className="font-medium text-foreground underline underline-offset-4">
          {mode === 'daftar' ? 'Masuk' : 'Daftar gratis'}
        </Link>
      </p>
      {mode === 'daftar' ? (
        <p className="mt-4 text-xs text-faint">
          Dengan mendaftar, kamu setuju dengan{' '}
          <Link to="/syarat" className="underline">
            Syarat layanan
          </Link>{' '}
          dan{' '}
          <Link to="/privasi" className="underline">
            Kebijakan privasi
          </Link>
          .
        </p>
      ) : null}
    </main>
  );
}
