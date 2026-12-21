import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Field, Textarea } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';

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
  /** `notify` asks the system to email the candidate a short note that they were not selected. */
  onConfirm: (reason: string, notify: boolean) => void;
}) {
  const [reason, setReason] = useState('');
  const [notify, setNotify] = useState(true);
  const close = () => {
    setReason('');
    setNotify(true);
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
        <label className="flex items-start gap-2.5 text-sm">
          <Checkbox checked={notify} onChange={setNotify} className="mt-0.5" />
          <span>
            Email the candidate to let them know
            <span className="block text-xs text-muted-foreground">A short, courteous note without your reason. You do not see their address, so they stay anonymous to you.</span>
          </span>
        </label>
        <DialogFooter>
          <Button onClick={close}>Cancel</Button>
          <Button variant="danger" loading={pending} disabled={!reason.trim()} onClick={() => onConfirm(reason.trim(), notify)}>
            Reject candidate
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
