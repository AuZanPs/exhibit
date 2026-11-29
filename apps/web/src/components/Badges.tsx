import type { ReactNode } from 'react';
import type {
  Confidence,
  DocumentStatus,
  ItemFlag,
  ItemStatus,
  QuestionnaireStatus,
  YesNo,
} from '@exhibit/shared';
import {
  CONFIDENCE,
  DOCUMENT_STATUS,
  FLAGS,
  ITEM_STATUS,
  QUESTIONNAIRE_STATUS,
  YES_NO,
} from '@/lib/labels';
import { Tip } from './Tip';

export function Stamp({
  tone,
  children,
  tilt = false,
  className,
}: {
  tone: string;
  children: ReactNode;
  tilt?: boolean;
  className?: string;
}) {
  return (
    <span className={`stamp stamp--${tone}${tilt ? ' stamp--tilt' : ''}${className ? ` ${className}` : ''}`}>
      {children}
    </span>
  );
}

export function ItemStamp({ status }: { status: ItemStatus }) {
  const s = ITEM_STATUS[status];
  return <Stamp tone={s.stamp}>{s.label}</Stamp>;
}

export function QuestionnaireStamp({ status }: { status: QuestionnaireStatus }) {
  const s = QUESTIONNAIRE_STATUS[status];
  return <Stamp tone={s.stamp}>{s.label}</Stamp>;
}

export function DocumentStamp({ status }: { status: DocumentStatus }) {
  const s = DOCUMENT_STATUS[status];
  return <Stamp tone={s.stamp}>{s.label}</Stamp>;
}

export function YesNoPill({ value }: { value: YesNo | null }) {
  if (!value) return <span className="yn">—</span>;
  return (
    <span className={`yn yn--${value}`} aria-label={`Answer: ${YES_NO[value]}`}>
      {YES_NO[value]}
    </span>
  );
}

export function ConfidenceChip({ level, score }: { level: Confidence | null; score?: number | null }) {
  if (!level) return null;
  const meta = CONFIDENCE[level];
  return (
    <Tip content={`${meta.hint}${score != null ? ` Score ${score.toFixed(2)}.` : ''}`}>
      {(props) => (
        <span className="confidence" data-level={level} {...props}>
          <span className="confidence__bars" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <span>
            <span className="sr-only">Confidence: </span>
            {meta.label}
          </span>
        </span>
      )}
    </Tip>
  );
}

export function FlagBadge({ flag }: { flag: ItemFlag }) {
  const meta = FLAGS[flag];
  const tone = meta.tone === 'neutral' ? '' : ` flag--${meta.tone}`;
  return (
    <Tip content={meta.hint}>
      {(props) => (
        <span className={`flag${tone}`} {...props}>
          {meta.label}
        </span>
      )}
    </Tip>
  );
}

export function FlagList({ flags }: { flags: ItemFlag[] }) {
  if (flags.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="Flags">
      {flags.map((f) => (
        <li key={f} className="flex">
          <FlagBadge flag={f} />
        </li>
      ))}
    </ul>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="kbd">{children}</kbd>;
}
