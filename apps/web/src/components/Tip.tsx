import { useId, type ReactElement, type ReactNode } from 'react';

/**
 * A short explanation on hover and keyboard focus. The trigger is focusable
 * and points at the bubble with aria-describedby, so screen readers hear it.
 */
export function Tip({
  content,
  children,
  align = 'center',
}: {
  content: ReactNode;
  children: (props: { 'aria-describedby': string; tabIndex: 0 }) => ReactElement;
  align?: 'center' | 'start';
}) {
  const id = useId();
  return (
    <span className={`tip${align === 'start' ? ' tip--start' : ''}`}>
      {children({ 'aria-describedby': id, tabIndex: 0 })}
      <span role="tooltip" id={id} className="tip__bubble">
        {content}
      </span>
    </span>
  );
}
