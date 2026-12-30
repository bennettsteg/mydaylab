"use client";

import { useState } from "react";

import { useKeyedState, useLoadedFor } from "@/components/student/useKeyedState";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { CourseDropImpact } from "@/lib/student/courses/drop";
import { deleteCourse, getCourseDropImpact } from "@/server-actions/student/course-actions";

interface CourseDropDialogProps {
  course: { id: string; name: string } | null;
  onClose: () => void;
  refreshCourses: () => void;
}

function plural(count: number, noun: string): string {
  if (count === 1) return `1 ${noun}`;
  const many = noun.endsWith("y") ? `${noun.slice(0, -1)}ies` : `${noun}s`;
  return `${count} ${many}`;
}

function dropSentence(impact: CourseDropImpact): string {
  const parts = ["the course"];
  if (impact.assignments > 0) parts.push(plural(impact.assignments, "assignment"));
  if (impact.gradeCategories > 0) parts.push(plural(impact.gradeCategories, "grade category"));
  if (impact.gradeEntries > 0) parts.push(plural(impact.gradeEntries, "grade entry"));
  const list =
    parts.length === 1
      ? parts[0]
      : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
  return `This permanently deletes ${list}. This cannot be undone.`;
}

export function CourseDropDialog({ course, onClose, refreshCourses }: CourseDropDialogProps) {
  const [submitting, setSubmitting] = useState(false);
  const courseId = course?.id ?? null;
  const impact = useLoadedFor(courseId, getCourseDropImpact);
  const [error, setError] = useKeyedState<string>(courseId);

  async function handleConfirm() {
    if (!course) return;
    setSubmitting(true);
    try {
      const result = await deleteCourse(course.id);
      refreshCourses();
      if (!result.ok) {
        setError(course.id, result.error);
        return;
      }
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={course !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Drop {course?.name}?</DialogTitle>
          <DialogDescription>
            {impact === null
              ? "Checking what this will delete…"
              : dropSentence(impact)}
          </DialogDescription>
        </DialogHeader>
        {error && <p className="text-sm text-destructive">{error}</p>}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={handleConfirm}
            disabled={submitting || impact === null || error !== null}
          >
            {submitting ? "Dropping…" : "Drop course"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
