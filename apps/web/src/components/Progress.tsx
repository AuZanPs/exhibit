import type { ItemStatus } from '@exhibit/shared';
import { formatNumber } from '@/lib/format';

const SEGMENTS: { status: ItemStatus; cls: string; label: string }[] = [
  { status: 'approved', cls: 'approved', label: 'Approved' },
  { status: 'drafted', cls: 'drafted', label: 'Drafted' },
  { status: 'needs_review', cls: 'review', label: 'Needs review' },
  { status: 'drafting', cls: 'drafting', label: 'Drafting' },
  { status: 'rejected', cls: 'rejected', label: 'Rejected' },
];

/** One track, split by item status; pending is the empty part. */
export function StatusProgress({
  counts,
  total,
  thin = false,
  legend = false,
  label = 'Progress',
}: {
  counts: Partial<Record<ItemStatus, number>>;
  total: number;
  thin?: boolean;
  legend?: boolean;
  label?: string;
}) {
  const safeTotal = Math.max(1, total);
  const approved = counts.approved ?? 0;
  const reviewed = approved + (counts.rejected ?? 0);
  const drafted = total - (counts.pending ?? 0) - (counts.drafting ?? 0);
  return (
    <div>
      <div
        className={`progress${thin ? ' progress--thin' : ''}`}
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={reviewed}
        aria-valuetext={`${formatNumber(drafted)} of ${formatNumber(total)} drafted, ${formatNumber(approved)} approved`}
      >
        {SEGMENTS.map(({ status, cls }) => {
          const n = counts[status] ?? 0;
          if (n <= 0) return null;
          return (
            <span
              key={status}
              className={`progress__seg progress__seg--${cls}`}
              style={{ width: `${(n / safeTotal) * 100}%` }}
            />
          );
        })}
      </div>
      {legend ? (
        <ul className="legend" aria-hidden="true">
          {SEGMENTS.filter((s) => s.status !== 'drafting' || (counts.drafting ?? 0) > 0).map(({ status, cls, label: l }) => (
            <li key={status}>
              <i className={`progress__seg--${cls}`} />
              {l} <span className="text-foreground">{formatNumber(counts[status] ?? 0)}</span>
            </li>
          ))}
          <li>
            <i style={{ background: 'var(--input)', boxShadow: 'inset 0 0 0 1px var(--line)' }} />
            Pending <span className="text-foreground">{formatNumber(counts.pending ?? 0)}</span>
          </li>
        </ul>
      ) : null}
    </div>
  );
}

/** A value against a limit; warns past 75%, alarms past 95%. */
export function Meter({ value, max, label }: { value: number; max: number; label: string }) {
  const ratio = max > 0 ? value / max : value > 0 ? 1 : 0;
  const tone = ratio >= 0.95 ? 'over' : ratio >= 0.75 ? 'warn' : 'ok';
  return (
    <div
      className="meter"
      data-tone={tone}
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={Math.min(value, max)}
    >
      <div className="meter__fill" style={{ width: `${Math.min(100, ratio * 100)}%` }} />
    </div>
  );
}
