import { useId, type ComponentProps } from "react";

export const CONTROL =
  "w-full rounded border border-zinc-300 bg-white px-3 py-2 text-sm focus:outline-2 focus:outline-brand-blue";

export function PrimaryButton(props: Omit<ComponentProps<"button">, "className">) {
  return (
    <button
      {...props}
      className="w-full rounded bg-brand-purple px-4 py-2.5 font-medium text-white hover:bg-brand-purple/90 disabled:cursor-not-allowed disabled:bg-zinc-400"
    />
  );
}

interface TextFieldProps {
  type: "email" | "password";
  label: string;
  value: string;
  onChange: (value: string) => void;
}

export function TextField({ type, label, value, onChange }: TextFieldProps) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">
        {label}
      </label>
      <input
        id={id}
        type={type}
        className={CONTROL}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}
