import { useId, type ComponentPropsWithRef, type ReactNode } from 'react';

type FieldShellProps = {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  className?: string;
  children: (ids: { id: string; describedBy: string | undefined; invalid: boolean }) => ReactNode;
};

/** Label, control, hint and error, wired together for assistive tech. */
export function FieldShell({ label, hint, error, className, children }: FieldShellProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ') || undefined;
  return (
    <div className={`field${className ? ` ${className}` : ''}`}>
      <label htmlFor={id} className="field__label">
        {label}
      </label>
      {children({ id, describedBy, invalid: Boolean(error) })}
      {hint ? (
        <p id={hintId} className="field__hint">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="field__error">
          {error}
        </p>
      ) : null}
    </div>
  );
}

type InputProps = ComponentPropsWithRef<'input'> & {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  mono?: boolean;
  fieldClassName?: string;
};

export function TextField({ label, hint, error, mono, fieldClassName, className, ...rest }: InputProps) {
  return (
    <FieldShell label={label} hint={hint} error={error} className={fieldClassName}>
      {({ id, describedBy, invalid }) => (
        <input
          id={id}
          aria-describedby={describedBy}
          aria-invalid={invalid || undefined}
          className={`input${mono ? ' input--mono' : ''}${className ? ` ${className}` : ''}`}
          {...rest}
        />
      )}
    </FieldShell>
  );
}

type TextAreaProps = ComponentPropsWithRef<'textarea'> & {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  fieldClassName?: string;
};

export function TextAreaField({ label, hint, error, fieldClassName, className, ...rest }: TextAreaProps) {
  return (
    <FieldShell label={label} hint={hint} error={error} className={fieldClassName}>
      {({ id, describedBy, invalid }) => (
        <textarea
          id={id}
          aria-describedby={describedBy}
          aria-invalid={invalid || undefined}
          className={`input${className ? ` ${className}` : ''}`}
          {...rest}
        />
      )}
    </FieldShell>
  );
}

type SelectProps = ComponentPropsWithRef<'select'> & {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  fieldClassName?: string;
  options: { value: string; label: string }[];
};

export function SelectField({ label, hint, error, fieldClassName, className, options, ...rest }: SelectProps) {
  return (
    <FieldShell label={label} hint={hint} error={error} className={fieldClassName}>
      {({ id, describedBy, invalid }) => (
        <select
          id={id}
          aria-describedby={describedBy}
          aria-invalid={invalid || undefined}
          className={`input${className ? ` ${className}` : ''}`}
          {...rest}
        >
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      )}
    </FieldShell>
  );
}
