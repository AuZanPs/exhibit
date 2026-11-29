import type { ReactNode } from 'react';
import { errorMessage } from '@/lib/api';
import { AlertIcon } from './icons';
import { Button } from './Button';

export function Spinner({ size = 20, label }: { size?: number; label?: string }) {
  return (
    <span
      className="spinner"
      style={{ width: size, height: size }}
      role={label ? 'status' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    />
  );
}

export function LoadingState({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="state" role="status" aria-live="polite">
      <Spinner size={28} />
      <p className="state__body">{label}</p>
    </div>
  );
}

/** Grey placeholder lines in the shape of what is loading. */
export function Skeleton({ lines = 3, className }: { lines?: number; className?: string }) {
  return (
    <div className={`flex flex-col gap-2.5${className ? ` ${className}` : ''}`} aria-hidden="true">
      {Array.from({ length: lines }, (_, i) => (
        <span
          key={i}
          className="skeleton-line"
          style={{ width: `${i === lines - 1 ? 55 : 100 - ((i * 13) % 30)}%` }}
        />
      ))}
    </div>
  );
}

export function SkeletonCards({ count = 3, lines = 3 }: { count?: number; lines?: number }) {
  return (
    <div className="flex flex-col gap-3" role="status" aria-label="Loading">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="card card--pad">
          <Skeleton lines={lines} />
        </div>
      ))}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  body,
  children,
  eyebrow,
}: {
  icon?: ReactNode;
  title: string;
  body?: ReactNode;
  children?: ReactNode;
  eyebrow?: string;
}) {
  return (
    <div className="state">
      {icon ? <span className="state__icon">{icon}</span> : null}
      {eyebrow ? <p className="label-mono">{eyebrow}</p> : null}
      <h2 className="state__title">{title}</h2>
      {body ? <div className="state__body">{body}</div> : null}
      {children ? <div className="mt-2 flex flex-wrap justify-center gap-3">{children}</div> : null}
    </div>
  );
}

export function ErrorState({
  error,
  title = 'This did not load',
  onRetry,
}: {
  error: unknown;
  title?: string;
  onRetry?: () => void;
}) {
  return (
    <div className="state" role="alert">
      <span className="state__icon">
        <AlertIcon size={22} />
      </span>
      <h2 className="state__title">{title}</h2>
      <p className="state__body">{errorMessage(error)}</p>
      {onRetry ? (
        <Button variant="outline" onClick={onRetry} className="mt-2">
          Try again
        </Button>
      ) : null}
    </div>
  );
}

export function InlineError({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <p className="note note--error" role="alert">
      <AlertIcon size={18} />
      <span>{errorMessage(error)}</span>
    </p>
  );
}
