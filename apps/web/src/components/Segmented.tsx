import { useRef, type KeyboardEvent } from 'react';

export type SegmentOption<T extends string> = { value: T; label: string; count?: number };

/**
 * The segmented tab track. As tabs (`role="tablist"`) it moves with arrow
 * keys; as a filter it is a row of pressed toggles.
 */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  mode = 'tabs',
  idPrefix,
}: {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  mode?: 'tabs' | 'toggle';
  idPrefix?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (mode !== 'tabs') return;
    let next = -1;
    if (event.key === 'ArrowRight') next = (index + 1) % options.length;
    else if (event.key === 'ArrowLeft') next = (index - 1 + options.length) % options.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = options.length - 1;
    if (next < 0) return;
    event.preventDefault();
    const option = options[next];
    if (!option) return;
    onChange(option.value);
    ref.current?.querySelectorAll<HTMLButtonElement>('button')[next]?.focus();
  }

  return (
    <div
      ref={ref}
      className="segmented"
      role={mode === 'tabs' ? 'tablist' : 'group'}
      aria-label={label}
    >
      {options.map((option, index) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            className="segmented__item"
            role={mode === 'tabs' ? 'tab' : undefined}
            id={idPrefix ? `${idPrefix}-tab-${option.value}` : undefined}
            aria-controls={idPrefix ? `${idPrefix}-panel` : undefined}
            aria-selected={mode === 'tabs' ? selected : undefined}
            aria-pressed={mode === 'toggle' ? selected : undefined}
            tabIndex={mode === 'tabs' && !selected ? -1 : 0}
            onClick={() => onChange(option.value)}
            onKeyDown={(event) => onKeyDown(event, index)}
          >
            {option.label}
            {option.count !== undefined ? (
              <span className="segmented__count">{option.count}</span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
