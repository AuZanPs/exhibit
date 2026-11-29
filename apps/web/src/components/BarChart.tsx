import { useId, useState } from 'react';

export type Bar = { key: string; label: string; value: number; display: string; detail?: string };

/**
 * A plain SVG column chart: hairline baseline, a label every few columns,
 * and a readout line that names the column under the pointer or focus.
 */
export function BarChart({
  bars,
  height = 120,
  label,
  emptyText = 'Nothing yet',
}: {
  bars: Bar[];
  height?: number;
  label: string;
  emptyText?: string;
}) {
  const [active, setActive] = useState<number | null>(null);
  const titleId = useId();
  const width = 600;
  const pad = 18;
  const max = Math.max(0, ...bars.map((b) => b.value));
  const n = Math.max(1, bars.length);
  const slot = width / n;
  const barW = Math.max(2, Math.min(28, slot * 0.68));
  const plotH = height - pad;
  const every = Math.ceil(n / 7);
  const shown = active != null ? bars[active] : null;
  const total = bars.reduce((s, b) => s + b.value, 0);

  return (
    <div>
      <svg
        className="chart"
        viewBox={`0 0 ${width} ${height}`}
        role="group"
        aria-labelledby={titleId}
        preserveAspectRatio="none"
        style={{ height }}
        onMouseLeave={() => setActive(null)}
      >
        <title id={titleId}>{label}</title>
        <line className="chart__axis" x1={0} x2={width} y1={plotH + 0.5} y2={plotH + 0.5} />
        {bars.map((b, i) => {
          const h = max > 0 ? Math.max(b.value > 0 ? 2 : 0, (b.value / max) * (plotH - 6)) : 0;
          const x = i * slot + (slot - barW) / 2;
          return (
            <g
              key={b.key}
              className="chart__col"
              tabIndex={0}
              role="img"
              aria-label={`${b.label}: ${b.display}${b.detail ? `, ${b.detail}` : ''}`}
              onMouseEnter={() => setActive(i)}
              onFocus={() => setActive(i)}
              onBlur={() => setActive(null)}
            >
              <rect x={i * slot} y={0} width={slot} height={plotH} fill="transparent" />
              <rect
                className={`chart__bar${b.value <= 0 ? ' chart__bar--empty' : ''}`}
                x={x}
                y={plotH - Math.max(h, 1)}
                width={barW}
                height={Math.max(h, 1)}
                rx={1.5}
              />
              {i % every === 0 ? (
                <text className="chart__label" x={i * slot + slot / 2} y={height - 3} textAnchor="middle">
                  {b.label}
                </text>
              ) : null}
            </g>
          );
        })}
      </svg>
      <p className="chart-readout" aria-live="polite">
        {total <= 0
          ? emptyText
          : shown
            ? `${shown.label} · ${shown.display}${shown.detail ? ` · ${shown.detail}` : ''}`
            : 'Hover or focus a column for detail'}
      </p>
    </div>
  );
}
