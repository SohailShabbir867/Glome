import { forwardRef, useId } from 'react';

const base =
  'w-full rounded-xl border bg-white px-3.5 text-sm text-forest placeholder:text-ink-light transition-colors focus:border-forest focus:outline-none focus:ring-2 focus:ring-forest/15 disabled:bg-cream disabled:text-ink-light';

// Label + control + hint/error, wired together for screen readers.
export function Field({ label, hint, error, required, children, className = '', htmlFor }) {
  return (
    <div className={className}>
      {label && (
        <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-semibold text-forest">
          {label}
          {required && <span className="ml-0.5 text-danger" aria-hidden>*</span>}
        </label>
      )}
      {children}
      {error ? (
        <p role="alert" className="mt-1.5 text-xs font-medium text-danger">
          {error}
        </p>
      ) : hint ? (
        <p className="mt-1.5 text-xs text-ink-muted">{hint}</p>
      ) : null}
    </div>
  );
}

export const Input = forwardRef(function Input({ label, hint, error, className = '', wrapperClassName = '', required, id, ...props }, ref) {
  const auto = useId();
  const fid = id || auto;
  return (
    <Field label={label} hint={hint} error={error} required={required} htmlFor={fid} className={wrapperClassName}>
      <input
        ref={ref}
        id={fid}
        required={required}
        aria-invalid={error ? true : undefined}
        className={`${base} h-11 ${error ? 'border-danger' : 'border-line'} ${className}`}
        {...props}
      />
    </Field>
  );
});

export const Textarea = forwardRef(function Textarea({ label, hint, error, className = '', wrapperClassName = '', required, id, rows = 4, ...props }, ref) {
  const auto = useId();
  const fid = id || auto;
  return (
    <Field label={label} hint={hint} error={error} required={required} htmlFor={fid} className={wrapperClassName}>
      <textarea
        ref={ref}
        id={fid}
        rows={rows}
        required={required}
        aria-invalid={error ? true : undefined}
        className={`${base} py-2.5 ${error ? 'border-danger' : 'border-line'} ${className}`}
        {...props}
      />
    </Field>
  );
});

export const Select = forwardRef(function Select({ label, hint, error, className = '', wrapperClassName = '', required, id, children, ...props }, ref) {
  const auto = useId();
  const fid = id || auto;
  return (
    <Field label={label} hint={hint} error={error} required={required} htmlFor={fid} className={wrapperClassName}>
      <select
        ref={ref}
        id={fid}
        required={required}
        aria-invalid={error ? true : undefined}
        className={`${base} h-11 ${error ? 'border-danger' : 'border-line'} ${className}`}
        {...props}
      >
        {children}
      </select>
    </Field>
  );
});

// An on/off switch. Always give it a visible label next to it.
export function Toggle({ checked, onChange, label, disabled, description }) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4">
      <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer">
        <span className="block text-sm font-semibold text-forest">{label}</span>
        {description && <span className="mt-0.5 block text-xs text-ink-muted">{description}</span>}
      </label>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-50 ${checked ? 'bg-forest' : 'bg-[#cfc8bb]'}`}
      >
        <span
          className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-5' : ''}`}
        />
      </button>
    </div>
  );
}
