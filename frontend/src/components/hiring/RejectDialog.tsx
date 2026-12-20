import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Field, Textarea } from '@/components/ui/input';

/** Asks for the reason before a candidate is rejected. The reason is stored with the decision. */
export function RejectDialog({
  open,
  candidate,
  pending,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  candidate: string;
  pending: boolean;
  onCancel: () => void;
  onConfirm: (reason: string) => void;
}) {
  const [reason, setReason] = useState('');
  const close = () => {
    setReason('');
    onCancel();
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && close()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Reject {candidate}?</DialogTitle>
          <DialogDescription>
            The candidate leaves the shortlist. If they held a shortlist place, the top backup candidate takes it.
          </DialogDescription>
        </DialogHeader>
        <Field label="Reason" htmlFor="reject-reason" required hint="Visible to your hiring team.">
          <Textarea id="reject-reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={2000} autoFocus />
        </Field>
        <DialogFooter>
          <Button onClick={close}>Cancel</Button>
          <Button variant="danger" loading={pending} disabled={!reason.trim()} onClick={() => onConfirm(reason.trim())}>
            Reject candidate
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
