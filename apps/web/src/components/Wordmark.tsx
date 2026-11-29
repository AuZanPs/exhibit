import { LogoMark } from './icons';

export function Wordmark({ compact = false }: { compact?: boolean }) {
  return (
    <span className="wordmark">
      <LogoMark className="wordmark__mark" size={compact ? 22 : 26} />
      <span>Exhibit</span>
    </span>
  );
}
