"use client";

import { useState } from "react";

import { useLoadedFor } from "@/components/student/useKeyedState";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  deleteGradeCategory,
  getGradeCategoryDeleteImpact,
} from "@/server-actions/student/grade-actions";

interface CategoryDeleteDialogProps {
  category: { id: string; name: string } | null;
  onClose: () => void;
  refreshGrades: () => void;
}

async function loadEntryCount(categoryId: string): Promise<number> {
  const impact = await getGradeCategoryDeleteImpact(categoryId);
  return impact?.entries ?? 0;
}

export function CategoryDeleteDialog({
  category,
  onClose,
  refreshGrades,
}: CategoryDeleteDialogProps) {
  const [submitting, setSubmitting] = useState(false);
  const entries = useLoadedFor(category?.id ?? null, loadEntryCount);

  async function handleConfirm() {
    if (!category) return;
    setSubmitting(true);
    try {
      await deleteGradeCategory(category.id);
      refreshGrades();
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={category !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Delete {category?.name}?</DialogTitle>
          <DialogDescription>
            {entries === null
              ? "Checking what this will delete…"
              : entries === 0
                ? "This permanently deletes the category. This cannot be undone."
                : `This permanently deletes the category and ${entries} grade ${entries === 1 ? "entry" : "entries"}. This cannot be undone.`}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={handleConfirm}
            disabled={submitting || entries === null}
          >
            {submitting ? "Deleting…" : "Delete category"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
