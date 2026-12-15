import type { DocumentSummary } from "@policy-copilot/core";
import { useState, type FormEvent } from "react";
import { useDeleteDocument, useRenameDocument } from "../../queries.ts";
import { ErrorNotice } from "../ErrorNotice.tsx";
import { AlertDialog, Button, Dialog, Flex, TextField } from "../ui/index.ts";

type DialogProps = {
  doc: DocumentSummary;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export const RenameDialog = ({ doc, open, onOpenChange }: DialogProps) => {
  const rename = useRenameDocument(doc.id);
  const [title, setTitle] = useState(doc.title);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (title.trim() === doc.title) return onOpenChange(false);
    rename.mutate(title, { onSuccess: () => onOpenChange(false) });
  };

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        // Each opening starts clean: the current title and no error from a past attempt.
        if (next) {
          setTitle(doc.title);
          rename.reset();
        }
        onOpenChange(next);
      }}
    >
      <Dialog.Content maxWidth="440px">
        <Dialog.Title>Rename policy</Dialog.Title>
        <form onSubmit={submit}>
          <Flex direction="column" gap="3">
            <TextField.Root
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={200}
              aria-label="Policy title"
            />
            {rename.isError && <ErrorNotice error={rename.error} />}
            <Flex gap="3" justify="end">
              <Dialog.Close>
                <Button type="button" variant="soft" color="gray">
                  Cancel
                </Button>
              </Dialog.Close>
              <Button type="submit" disabled={!title.trim()} loading={rename.isPending}>
                Save
              </Button>
            </Flex>
          </Flex>
        </form>
      </Dialog.Content>
    </Dialog.Root>
  );
};

export const DeleteDialog = ({ doc, open, onOpenChange }: DialogProps) => {
  const remove = useDeleteDocument(doc.id);
  return (
    <AlertDialog.Root
      open={open}
      onOpenChange={(next) => {
        if (next) remove.reset();
        onOpenChange(next);
      }}
    >
      <AlertDialog.Content maxWidth="440px">
        <AlertDialog.Title>Delete {doc.title}?</AlertDialog.Title>
        <AlertDialog.Description size="2">
          The policy and its analyses are removed. This can't be undone.
        </AlertDialog.Description>
        {remove.isError && <ErrorNotice error={remove.error} />}
        <Flex gap="3" mt="4" justify="end">
          <AlertDialog.Cancel>
            <Button variant="soft" color="gray">
              Cancel
            </Button>
          </AlertDialog.Cancel>
          <Button
            color="red"
            loading={remove.isPending}
            // Close before the list refetch removes this row, so the dialog never unmounts open.
            onClick={() => remove.mutate(undefined, { onSuccess: () => onOpenChange(false) })}
          >
            Delete
          </Button>
        </Flex>
      </AlertDialog.Content>
    </AlertDialog.Root>
  );
};
