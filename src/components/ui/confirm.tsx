import * as React from 'react';
import { Button } from './button';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from './dialog';

type Props = Omit<React.ComponentProps<typeof Button>, 'onClick' | 'title' | 'type' | 'asChild'> & {
  title: string;
  description: React.ReactNode;
  confirmLabel: string;
  /** The confirm button turns red for actions that end or remove something. */
  danger?: boolean;
  onConfirm: () => void;
};

/** Two steps for an action that is hard to undo: the button only opens the question, the answer runs it. */
export function ConfirmButton({ title, description, confirmLabel, danger, onConfirm, ...button }: Props) {
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button {...button} type="button" onClick={() => setOpen(true)} />
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          <DialogFooter className="mt-3">
            <DialogClose asChild>
              <Button variant="outline">Kembali</Button>
            </DialogClose>
            <Button
              variant={danger ? 'destructive' : 'default'}
              onClick={() => {
                setOpen(false);
                onConfirm();
              }}
            >
              {confirmLabel}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
