import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { AgentStep, QuestionnaireDetail, RunEvent } from '@exhibit/shared';
import { api } from './api';
import { keys, patchCachedItem } from './queries';

const EVENT_TYPES: RunEvent['type'][] = [
  'run.started',
  'item.started',
  'item.step',
  'item.done',
  'run.progress',
  'run.paused',
  'run.finished',
  'run.error',
];

export type StreamState = 'idle' | 'connecting' | 'open' | 'reconnecting' | 'closed';

/** Parse one SSE message into a RunEvent, whether the server names events or not. */
function parseEvent(message: MessageEvent<string>): RunEvent | null {
  try {
    const data = JSON.parse(message.data) as Partial<RunEvent> & Record<string, unknown>;
    if (typeof data !== 'object' || data === null) return null;
    if (typeof data.type === 'string') return data as RunEvent;
    if (message.type && message.type !== 'message') return { ...data, type: message.type } as RunEvent;
    return null;
  } catch {
    return null;
  }
}

/**
 * Open the run's event stream with EventSource (which reconnects on its own,
 * sending Last-Event-ID), and fold every event into the cached questionnaire.
 * After a reconnect the detail is refetched, so nothing missed in the gap is
 * lost.
 */
export function useRunStream(
  wid: string,
  qid: string,
  enabled: boolean,
  onEvent?: (event: RunEvent) => void,
) {
  const qc = useQueryClient();
  const key = keys.questionnaire(wid, qid);
  const [state, setState] = useState<StreamState>('idle');
  const [traces, setTraces] = useState<Record<string, AgentStep[]>>({});
  const [progress, setProgress] = useState<{ done: number; total: number; costMicros: number } | null>(
    null,
  );
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;

  const resetTrace = useCallback((itemId: string) => {
    setTraces((t) => ({ ...t, [itemId]: [] }));
  }, []);

  useEffect(() => {
    if (!enabled) {
      setState('idle');
      return;
    }
    if (typeof EventSource === 'undefined') {
      setState('closed');
      return;
    }
    let hadError = false;
    const source = new EventSource(api.questionnaires.streamUrl(wid, qid), { withCredentials: true });
    setState('connecting');

    const setDetail = (fn: (d: QuestionnaireDetail) => QuestionnaireDetail) =>
      qc.setQueryData<QuestionnaireDetail>(key, (old) => (old ? fn(old) : old));

    const handle = (message: MessageEvent<string>) => {
      const event = parseEvent(message);
      if (!event) return;
      switch (event.type) {
        case 'run.started':
          setDetail((d) => ({ ...d, status: 'running' }));
          setProgress((p) => ({ done: p?.done ?? 0, total: event.total, costMicros: p?.costMicros ?? 0 }));
          break;
        case 'item.started':
          setTraces((t) => ({ ...t, [event.itemId]: [] }));
          setDetail((d) => patchCachedItem(d, event.itemId, (it) => ({ ...it, status: 'drafting' }))!);
          break;
        case 'item.step':
          setTraces((t) => ({ ...t, [event.itemId]: [...(t[event.itemId] ?? []), event.step] }));
          break;
        case 'item.done':
          setDetail((d) => patchCachedItem(d, event.item.id, () => event.item)!);
          setTraces((t) => {
            const { [event.item.id]: _done, ...rest } = t;
            return rest;
          });
          break;
        case 'run.progress':
          setProgress({ done: event.done, total: event.total, costMicros: event.costMicros });
          setDetail((d) => ({ ...d, costMicros: Math.max(d.costMicros, event.costMicros) }));
          break;
        case 'run.paused':
          setDetail((d) => ({ ...d, status: 'paused' }));
          void qc.invalidateQueries({ queryKey: key });
          break;
        case 'run.finished':
          setDetail((d) => ({ ...d, status: 'review', costMicros: Math.max(d.costMicros, event.costMicros) }));
          void qc.invalidateQueries({ queryKey: key });
          void qc.invalidateQueries({ queryKey: keys.usage(wid) });
          void qc.invalidateQueries({ queryKey: keys.overview(wid) });
          void qc.invalidateQueries({ queryKey: keys.questionnaires(wid) });
          break;
        case 'run.error':
          break;
      }
      onEventRef.current?.(event);
    };

    source.onopen = () => {
      setState('open');
      if (hadError) void qc.invalidateQueries({ queryKey: key });
      hadError = false;
    };
    source.onerror = () => {
      hadError = true;
      setState(source.readyState === EventSource.CLOSED ? 'closed' : 'reconnecting');
    };
    source.onmessage = handle;
    for (const type of EVENT_TYPES) source.addEventListener(type, handle as EventListener);

    return () => {
      source.close();
      setState('idle');
    };
  }, [enabled, wid, qid, qc]);

  return { state, traces, progress, resetTrace };
}
