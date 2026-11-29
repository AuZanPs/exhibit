import { useState } from 'react';
import { applyMode, currentMode, storeMode, type Mode } from '@/lib/theme';
import { MoonIcon, SunIcon } from './icons';

export function ThemeToggle({ className }: { className?: string }) {
  const [mode, setMode] = useState<Mode>(() => currentMode());
  const next: Mode = mode === 'dark' ? 'light' : 'dark';
  return (
    <button
      type="button"
      className={`icon-button${className ? ` ${className}` : ''}`}
      aria-label={mode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
      onClick={() => {
        applyMode(next);
        storeMode(next);
        setMode(next);
      }}
    >
      {mode === 'dark' ? <SunIcon size={20} /> : <MoonIcon size={20} />}
    </button>
  );
}
