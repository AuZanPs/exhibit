import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { signOut } from './auth-client';
import { ME_KEY } from './hooks';

/** Sign out, forget every cached workspace, and go home. */
export function useSignOut() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return async () => {
    await signOut().catch(() => undefined);
    queryClient.setQueryData(ME_KEY, null);
    queryClient.removeQueries({ predicate: (q) => q.queryKey[0] === 'w' });
    navigate('/', { replace: true });
  };
}

/** Only same-site paths are followed after sign-in. */
export function safeNext(raw: string | null, fallback = '/app'): string {
  if (raw && raw.startsWith('/') && !raw.startsWith('//') && !raw.startsWith('/\\')) return raw;
  return fallback;
}
