import { useId, useState, type ComponentProps, type ReactNode } from "react";

const CONTROL =
  "w-full rounded border border-zinc-300 bg-white px-3 py-2 text-sm focus:outline-2 focus:outline-brand-blue aria-invalid:border-red-600";

export function PrimaryButton(props: Omit<ComponentProps<"button">, "className">) {
  return (
    <button
      {...props}
      className="w-full rounded bg-brand-purple px-4 py-2.5 font-medium text-white hover:bg-brand-purple/90 disabled:cursor-not-allowed disabled:bg-zinc-400"
    />
  );
}

interface FieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  hint?: string;
  placeholder?: string;
}

/** Shows an error only once the user has left the field, so an untouched form isn't all red. */
function useFieldState({ error, hint }: Pick<FieldProps, "error" | "hint">) {
  const id = useId();
  const [touched, setTouched] = useState(false);
  const message = touched ? error : undefined;
  return {
    id,
    message,
    controlProps: {
      id,
      className: CONTROL,
      onBlur: () => setTouched(true),
      "aria-invalid": message ? true : undefined,
      "aria-describedby": message || hint ? `${id}-note` : undefined,
    },
  };
}

function FieldShell({
  id,
  label,
  hint,
  message,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  message?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">
        {label}
      </label>
      {children}
      {(message || hint) && (
        <p id={`${id}-note`} className={`mt-1 text-xs ${message ? "text-red-700" : "text-brand-gray"}`}>
          {message ?? hint}
        </p>
      )}
    </div>
  );
}

export function TextField({
  type = "text",
  min,
  max,
  ...props
}: FieldProps & { type?: "text" | "date" | "email" | "password"; min?: string; max?: string }) {
  const { id, message, controlProps } = useFieldState(props);
  return (
    <FieldShell id={id} label={props.label} hint={props.hint} message={message}>
      <input
        {...controlProps}
        type={type}
        min={min}
        max={max}
        value={props.value}
        placeholder={props.placeholder}
        onChange={(event) => props.onChange(event.target.value)}
      />
    </FieldShell>
  );
}

export function TextAreaField(props: FieldProps) {
  const { id, message, controlProps } = useFieldState(props);
  return (
    <FieldShell id={id} label={props.label} hint={props.hint} message={message}>
      <textarea
        {...controlProps}
        rows={2}
        value={props.value}
        placeholder={props.placeholder}
        onChange={(event) => props.onChange(event.target.value)}
      />
    </FieldShell>
  );
}

export function SelectField({ options, ...props }: FieldProps & { options: readonly string[] }) {
  const { id, message, controlProps } = useFieldState(props);
  return (
    <FieldShell id={id} label={props.label} hint={props.hint} message={message}>
      <select
        {...controlProps}
        value={props.value}
        onChange={(event) => props.onChange(event.target.value)}
      >
        <option value="">{props.placeholder}</option>
        {options.map((option) => (
          <option key={option}>{option}</option>
        ))}
      </select>
    </FieldShell>
  );
}

/** A choice between a number of years and one open-ended alternative. */
export function TermField({
  legend,
  isFixed,
  onFixedChange,
  years,
  onYearsChange,
  alternativeLabel,
  error,
}: {
  legend: string;
  isFixed: boolean;
  onFixedChange: (isFixed: boolean) => void;
  years: string;
  onYearsChange: (years: string) => void;
  alternativeLabel: string;
  error?: string;
}) {
  const id = useId();
  return (
    <fieldset className="space-y-2 text-sm">
      <legend className="mb-1 font-medium">{legend}</legend>
      <div className="flex items-center gap-2">
        <input id={`${id}-fixed`} type="radio" className="accent-brand-blue" name={id} checked={isFixed} onChange={() => onFixedChange(true)} />
        <label htmlFor={`${id}-fixed`}>Fixed number of years</label>
        <input
          type="number"
          min={1}
          max={99}
          aria-label={`${legend}: years`}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className={`${CONTROL} max-w-20 disabled:bg-zinc-100 disabled:text-zinc-400`}
          disabled={!isFixed}
          value={years}
          onChange={(event) => onYearsChange(event.target.value)}
        />
      </div>
      <div className="flex items-center gap-2">
        <input id={`${id}-open`} type="radio" className="accent-brand-blue" name={id} checked={!isFixed} onChange={() => onFixedChange(false)} />
        <label htmlFor={`${id}-open`}>{alternativeLabel}</label>
      </div>
      {error && <p id={`${id}-error`} className="text-xs text-red-700">{error}</p>}
    </fieldset>
  );
}
