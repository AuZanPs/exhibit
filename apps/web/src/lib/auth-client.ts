import { createAuthClient } from 'better-auth/react';

export const authClient = createAuthClient({
  baseURL: window.location.origin,
  basePath: '/api/auth',
});

export const { signIn, signUp, signOut } = authClient;

/** Better Auth's error codes, said plainly. */
export function authErrorMessage(error: { code?: string; message?: string; status?: number }): string {
  const code = (error.code ?? '').toUpperCase();
  if (code.includes('INVALID_EMAIL_OR_PASSWORD') || code.includes('INVALID_PASSWORD'))
    return 'That email and password do not match.';
  if (code.includes('USER_ALREADY_EXISTS') || code.includes('EMAIL_ALREADY'))
    return 'An account with this email already exists. Try signing in.';
  if (code.includes('PASSWORD_TOO_SHORT')) return 'Use at least 8 characters for your password.';
  if (code.includes('PASSWORD_TOO_LONG')) return 'That password is too long.';
  if (code.includes('INVALID_EMAIL')) return 'Enter a valid email address.';
  if (code.includes('USER_NOT_FOUND')) return 'There is no account with this email yet.';
  if (error.status === 429) return 'Too many attempts. Wait a moment and try again.';
  if (error.status === 0) return 'You appear to be offline. Check your connection and try again.';
  return error.message?.trim() || 'That did not work. Try again in a moment.';
}
