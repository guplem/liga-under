// The small pieces of the registration form.
import type { ComponentChildren, InputHTMLAttributes } from 'preact';

/** Puts the cursor on the first wrong field, once it is drawn. */
export const focusFirstError = () => setTimeout(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), 50);

export function Field({ id, label, error, ...input }: { id: string; label: string; error?: string | undefined } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div class="field">
      <label for={id}>{label}</label>
      <input aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : undefined} {...input} id={id} />
      {error && <span class="field__error" id={`${id}-error`}>{error}</span>}
    </div>
  );
}

export function Choice({ name, legend, options, value, error, onChoose, children }: {
  name: string; legend: string; options: readonly (readonly [string, string])[]; value: string; error?: string | undefined; onChoose(value: string): void; children?: ComponentChildren;
}) {
  return (
    <fieldset class="reg-set" aria-describedby={error ? `${name}-error` : undefined}>
      <legend class="legend">{legend}</legend>
      {children}
      <div class="choice">
        {options.map(([key, label]) => (
          <label key={key}><input type="radio" name={name} value={key} checked={value === key} aria-invalid={error ? true : undefined} onChange={() => onChoose(key)} /><span>{label}</span></label>
        ))}
      </div>
      {error && <span class="field__error" id={`${name}-error`}>{error}</span>}
    </fieldset>
  );
}
