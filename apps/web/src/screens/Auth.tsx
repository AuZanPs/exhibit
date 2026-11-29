import { useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { Button } from '@/components/Button';
import { TextField } from '@/components/Field';
import { LoadingState } from '@/components/States';
import { authErrorMessage, signIn, signUp } from '@/lib/auth-client';
import { safeNext } from '@/lib/session';
import { ME_KEY, useMe, usePageTitle } from '@/lib/hooks';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function SignIn() {
  return <AuthScreen mode="sign-in" />;
}

export function SignUp() {
  return <AuthScreen mode="sign-up" />;
}

function AuthScreen({ mode }: { mode: 'sign-in' | 'sign-up' }) {
  const signingUp = mode === 'sign-up';
  usePageTitle(signingUp ? 'Create account' : 'Sign in');
  const [params] = useSearchParams();
  const demo = params.get('demo') === '1';
  const next = safeNext(params.get('next'), demo ? '/onboarding?demo=1' : '/app');
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const me = useMe();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ name?: string; email?: string; password?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  if (me.isPending) return <LoadingState />;
  if (me.data) return <Navigate to={next} replace />;

  async function submit(event: FormEvent) {
    event.preventDefault();
    const nextErrors: typeof errors = {};
    if (signingUp && name.trim().length < 2) nextErrors.name = 'Enter your name (at least 2 characters).';
    if (!EMAIL_RE.test(email.trim())) nextErrors.email = 'Enter a valid email address.';
    if (password.length < 8) nextErrors.password = 'Use at least 8 characters.';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setPending(true);
    setFormError(null);
    try {
      const result = signingUp
        ? await signUp.email({ name: name.trim(), email: email.trim(), password })
        : await signIn.email({ email: email.trim(), password });
      if (result.error) {
        setFormError(authErrorMessage(result.error));
        return;
      }
      await queryClient.invalidateQueries({ queryKey: ME_KEY });
      navigate(next, { replace: true });
    } catch {
      setFormError(authErrorMessage({ status: 0 }));
    } finally {
      setPending(false);
    }
  }

  const other = signingUp ? '/signin' : '/signup';
  const otherHref = params.get('next') ? `${other}?next=${encodeURIComponent(next)}` : other;

  return (
    <div className="page-col">
      <div className="auth-card">
        <h1 className="page-title">{signingUp ? 'Create your Exhibit account' : 'Sign in to Exhibit'}</h1>
        <p className="page-lede">
          {signingUp
            ? 'Free for two questionnaires a month. No card required.'
            : 'Pick up where your review left off.'}
        </p>
        <form className="mt-6 flex flex-col gap-4" onSubmit={submit} noValidate>
          {signingUp ? (
            <TextField
              label="Name"
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              error={errors.name}
              required
            />
          ) : null}
          <TextField
            label="Email"
            type="email"
            autoComplete="email"
            inputMode="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={errors.email}
            required
          />
          <TextField
            label="Password"
            type="password"
            autoComplete={signingUp ? 'new-password' : 'current-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={errors.password}
            hint={signingUp ? 'At least 8 characters.' : undefined}
            required
          />
          {formError ? (
            <p className="note note--error" role="alert">
              {formError}
            </p>
          ) : null}
          <Button type="submit" variant="primary" size="lg" block pending={pending}>
            {signingUp ? 'Create account' : 'Sign in'}
          </Button>
        </form>
        <p className="mt-6 text-sm text-muted-foreground">
          {signingUp ? 'Already have an account? ' : 'New to Exhibit? '}
          <Link to={otherHref} className="font-semibold text-foreground underline underline-offset-3">
            {signingUp ? 'Sign in' : 'Create a free account'}
          </Link>
        </p>
        {signingUp ? (
          <p className="mt-3 text-sm text-muted-foreground">
            By creating an account you agree to the{' '}
            <Link to="/terms" className="underline underline-offset-3">
              terms
            </Link>{' '}
            and{' '}
            <Link to="/privacy" className="underline underline-offset-3">
              privacy policy
            </Link>{' '}
            .
          </p>
        ) : null}
      </div>
    </div>
  );
}
