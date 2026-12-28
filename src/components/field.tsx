export const inputClass =
  "w-full rounded-md border bg-background px-3 py-2 text-sm outline-none focus:border-primary";

export function Field({ label, name, defaultValue, type = "text" }: {
  label: string;
  name: string;
  defaultValue?: string;
  type?: string;
}) {
  return (
    <label className="block space-y-1 text-sm font-medium">
      {label}
      <input className={inputClass} name={name} type={type} defaultValue={defaultValue} />
    </label>
  );
}
