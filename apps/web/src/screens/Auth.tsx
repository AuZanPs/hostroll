import { useRef, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { PLANS, isPaidPlan } from '@hostroll/shared';
import { Button } from '../components/Button';
import { Field, focusFirstInvalid } from '../components/Field';
import { safeNext, signIn, signUp, useSession } from '../lib/auth-client';
import { EMAIL_RE } from '../lib/format';
import { useTitle } from '../lib/title';

/** Better Auth answers with codes; the person reads a sentence. */
function authError(code: string | undefined): string {
  switch (code) {
    case 'INVALID_EMAIL_OR_PASSWORD':
      return 'That email and password do not match.';
    case 'USER_ALREADY_EXISTS':
    case 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL':
      return 'This email already has an account. Sign in instead.';
    case 'PASSWORD_TOO_SHORT':
      return 'Use at least 8 characters for your password.';
    case 'INVALID_EMAIL':
      return 'That email address does not look right.';
    default:
      return 'That did not work. Try again in a moment.';
  }
}

type Mode = 'sign-in' | 'sign-up';

export function AuthScreen({ mode }: { mode: Mode }) {
  const signingUp = mode === 'sign-up';
  useTitle(signingUp ? 'Create an account' : 'Sign in');
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const session = useSession();
  const form = useRef<HTMLFormElement>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const plan = params.get('plan');
  const next = plan ? `/app/billing?plan=${encodeURIComponent(plan)}` : safeNext(params.get('next'));

  if (session.data?.user) return <Navigate to={next} replace />;

  const errors = {
    email: !email.trim() ? 'Enter your email.' : !EMAIL_RE.test(email.trim()) ? 'That email address does not look right.' : null,
    password: !password
      ? 'Enter your password.'
      : signingUp && password.length < 8
        ? 'Use at least 8 characters.'
        : null,
  };
  const show = (k: keyof typeof errors) => (submitted || touched[k] ? errors[k] : null);
  const ready = email.trim() !== '' && password !== '';

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    setError(null);
    if (errors.email || errors.password) {
      focusFirstInvalid(form.current);
      return;
    }
    setPending(true);
    const res = signingUp
      ? await signUp.email({ name: name.trim() || email.split('@')[0] || 'Owner', email: email.trim(), password })
      : await signIn.email({ email: email.trim(), password });
    setPending(false);
    if (res.error) {
      setError(authError(res.error.code));
      return;
    }
    await queryClient.invalidateQueries();
    navigate(next, { replace: true });
  };

  const other = signingUp ? '/sign-in' : '/sign-up';
  const query = params.toString() ? `?${params.toString()}` : '';
  const blur = (k: string) => () => setTouched((t) => ({ ...t, [k]: true }));
  return (
    <main className="mx-auto flex min-h-[calc(100dvh-72px)] max-w-[420px] flex-col justify-center px-6 py-16">
      <h1 className="page-title">{signingUp ? 'Create your shop account' : 'Sign in to Hostroll'}</h1>
      <p className="mt-2 text-muted-foreground">
        {signingUp
          ? plan && isPaidPlan(plan)
            ? `Start free, then pick up the ${PLANS[plan].name} plan right after.`
            : `Free for ${PLANS.free.hostLimit} hosts. Change plans any time.`
          : 'Pick up your host schedule and payroll where you left off.'}
      </p>
      <form ref={form} onSubmit={submit} className="mt-8 space-y-5" noValidate>
        {signingUp ? (
          <Field label="Your name" optional>
            {(id) => (
              <input
                id={id}
                className="control"
                autoComplete="name"
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            )}
          </Field>
        ) : null}
        <Field label="Email" error={show('email')}>
          {(id, d, invalid) => (
            <input
              id={id}
              type="email"
              inputMode="email"
              required
              className="control"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              aria-describedby={d}
              aria-invalid={invalid || undefined}
              value={email}
              onBlur={blur('email')}
              onChange={(e) => setEmail(e.target.value)}
            />
          )}
        </Field>
        <Field
          label="Password"
          hint={signingUp ? 'At least 8 characters.' : undefined}
          error={show('password')}
        >
          {(id, d, invalid) => (
            <input
              id={id}
              type="password"
              required
              minLength={8}
              className="control"
              aria-describedby={d}
              aria-invalid={invalid || undefined}
              autoComplete={signingUp ? 'new-password' : 'current-password'}
              value={password}
              onBlur={blur('password')}
              onChange={(e) => setPassword(e.target.value)}
            />
          )}
        </Field>
        {error ? (
          <p className="notice notice--error" role="alert">
            {error}
          </p>
        ) : null}
        <Button type="submit" variant="primary" size="lg" block pending={pending} disabled={!ready}>
          {signingUp ? 'Create account' : 'Sign in'}
        </Button>
      </form>
      <p className="mt-6 text-sm text-muted-foreground">
        {signingUp ? 'Already have an account? ' : 'New to Hostroll? '}
        <Link to={`${other}${query}`} className="font-medium text-foreground underline underline-offset-4">
          {signingUp ? 'Sign in' : 'Sign up free'}
        </Link>
      </p>
      {signingUp ? (
        <p className="mt-4 text-[13px] text-muted-foreground">
          By signing up you agree to the{' '}
          <Link to="/terms" className="underline underline-offset-2">
            Terms of service
          </Link>{' '}
          and the{' '}
          <Link to="/privacy" className="underline underline-offset-2">
            Privacy policy
          </Link>
          .
        </p>
      ) : null}
    </main>
  );
}
