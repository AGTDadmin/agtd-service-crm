"use client";

export function ConfirmButton({
  action,
  fields,
  label,
  message,
  secondary = false,
}: {
  action: (data: FormData) => void | Promise<void>;
  fields: Record<string, string>;
  label: string;
  message: string;
  secondary?: boolean;
}) {
  return (
    <form
      action={action}
      onSubmit={(event) => {
        if (!confirm(message)) event.preventDefault();
      }}
    >
      {Object.entries(fields).map(([key, value]) => (
        <input key={key} type="hidden" name={key} value={value} />
      ))}
      <button className={secondary ? "secondary" : undefined}>{label}</button>
    </form>
  );
}
