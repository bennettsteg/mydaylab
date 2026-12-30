"use client";

import { useRouter } from "next/navigation";

import type { ActionResult } from "@/lib/actionResult";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { completeAssignment } from "@/server-actions/student/assignment-actions";

export function CompleteAssignmentDialog({
  assignment,
  onClose,
}: {
  assignment: { id: string; title: string } | null;
  onClose: () => void;
}) {
  const router = useRouter();

  async function confirmComplete(): Promise<ActionResult> {
    if (!assignment) return { ok: true };
    try {
      return await completeAssignment(assignment.id);
    } finally {
      router.refresh();
    }
  }

  return (
    <ConfirmDialog
      open={assignment !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title="Complete this assignment?"
      description={`"${assignment?.title ?? ""}" will be permanently deleted. This can't be undone.`}
      confirmLabel="Yes, complete"
      onConfirm={confirmComplete}
    />
  );
}
