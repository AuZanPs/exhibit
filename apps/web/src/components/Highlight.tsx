import { Fragment, useMemo } from 'react';

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Wrap every occurrence of the given words in <mark>, case-insensitively. */
export function Highlight({ text, terms }: { text: string; terms: string[] }) {
  const parts = useMemo(() => {
    const words = [...new Set(terms.map((t) => t.trim()).filter((t) => t.length > 1))];
    if (words.length === 0) return [text];
    const re = new RegExp(`(${words.sort((a, b) => b.length - a.length).map(escape).join('|')})`, 'gi');
    return text.split(re);
  }, [text, terms]);
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? <mark key={i}>{part}</mark> : <Fragment key={i}>{part}</Fragment>,
      )}
    </>
  );
}
