import * as React from 'react';
import { Button } from './button';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from './dialog';

export type Question = {
  title: string;
  description: React.ReactNode;
  confirmLabel: string;
  /** The confirm button turns red for actions that end or remove something. */
  danger?: boolean;
  onConfirm: () => void;
};

type Props = Omit<React.ComponentProps<typeof Button>, 'onClick' | 'title' | 'type' | 'asChild'> & Question;

/** The question before an action that is hard to undo. Open while `question` is set. */
export function ConfirmDialog({ question, onClose }: { question: Question | null; onClose: () => void }) {
  // Keep the words while the dialog animates out.
  const last = React.useRef(question);
  if (question) last.current = question;
  const q = question ?? last.current;
  return (
    <Dialog open={!!question} onOpenChange={(o) => !o && onClose()}>
      {q && (
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{q.title}</DialogTitle>
            <DialogDescription>{q.description}</DialogDescription>
          </DialogHeader>
          <DialogFooter className="mt-3">
            <DialogClose asChild>
              <Button variant="outline">Kembali</Button>
            </DialogClose>
            <Button
              variant={q.danger ? 'destructive' : 'default'}
              onClick={() => {
                onClose();
                q.onConfirm();
              }}
            >
              {q.confirmLabel}
            </Button>
          </DialogFooter>
        </DialogContent>
      )}
    </Dialog>
  );
}

/** Two steps for an action that is hard to undo: the button only opens the question, the answer runs it. */
export function ConfirmButton({ title, description, confirmLabel, danger, onConfirm, ...button }: Props) {
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button {...button} type="button" onClick={() => setOpen(true)} />
      <ConfirmDialog question={open ? { title, description, confirmLabel, danger, onConfirm } : null} onClose={() => setOpen(false)} />
    </>
  );
}
