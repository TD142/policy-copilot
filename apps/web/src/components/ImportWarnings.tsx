import { useState } from "react";

export const ImportWarnings = ({ warnings }: { warnings: string[] }) => {
  const [open, setOpen] = useState(true);
  if (!open || !warnings.length) return null;
  return (
    <div
      role="status"
      className="flex items-start justify-between gap-4 rounded-md bg-warn-soft px-4 py-3 text-sm text-warn"
    >
      <div>
        <p className="font-medium">Imported with some simplifications</p>
        <ul className="mt-1 list-disc pl-5">
          {warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      </div>
      <button type="button" onClick={() => setOpen(false)} className="text-xs underline">
        Dismiss
      </button>
    </div>
  );
};
