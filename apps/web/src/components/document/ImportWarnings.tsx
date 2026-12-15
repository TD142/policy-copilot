import { useState } from "react";
import { Button, Callout, Flex } from "../ui/index.ts";

/** What the importer simplified or left out; the import itself succeeded. */
export const ImportWarnings = ({ warnings }: { warnings: string[] }) => {
  const [open, setOpen] = useState(true);
  if (!open || !warnings.length) return null;
  return (
    <Callout.Root role="status" color="amber">
      <Flex justify="between" align="start" gap="4">
        <div>
          <Callout.Text weight="medium">Imported with some simplifications</Callout.Text>
          <ul className="mt-1 list-disc pl-5 text-sm">
            {warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
        <Button size="1" variant="ghost" onClick={() => setOpen(false)}>
          Dismiss
        </Button>
      </Flex>
    </Callout.Root>
  );
};
