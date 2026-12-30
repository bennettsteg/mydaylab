"use client";

import { useState } from "react";

import { useResetOnOpen } from "@/components/student/useResetOnOpen";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TimeInput } from "@/components/ui/time-input";
import { WEEKDAYS, inWeekOrder, weekdayShortLabel, type Weekday } from "@/lib/student/courses/weekday";
import { compareTimesOfDay, parseTimeOfDay } from "@/lib/time";
import { createCourse, updateCourse } from "@/server-actions/student/course-actions";

import type { CourseCardDTO } from "./types";

const PREFILL_START_TIME = "09:00";
const PREFILL_END_TIME = "10:00";

interface CourseFormValues {
  name: string;
  code: string;
  instructor: string;
  location: string;
  daysOfWeek: Weekday[];
  startTime: string;
  endTime: string;
}

const emptyValues: CourseFormValues = {
  name: "",
  code: "",
  instructor: "",
  location: "",
  daysOfWeek: [],
  startTime: PREFILL_START_TIME,
  endTime: PREFILL_END_TIME,
};

function toValues(course: CourseCardDTO | null): CourseFormValues {
  if (!course) return emptyValues;
  return {
    name: course.name,
    code: course.code ?? "",
    instructor: course.instructor ?? "",
    location: course.location ?? "",
    daysOfWeek: course.daysOfWeek,
    startTime: course.startTime ?? PREFILL_START_TIME,
    endTime: course.endTime ?? PREFILL_END_TIME,
  };
}

interface CourseFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  course: CourseCardDTO | null;
  onSaved: () => void;
}

export function CourseFormDialog({ open, onOpenChange, course, onSaved }: CourseFormDialogProps) {
  const [values, setValues] = useState<CourseFormValues>(emptyValues);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  useResetOnOpen(open, () => {
    setValues(toValues(course));
    setError(null);
  });

  const scheduled = values.daysOfWeek.length > 0;

  function toggleDay(day: Weekday, checked: boolean) {
    setValues((prev) => ({
      ...prev,
      daysOfWeek: checked
        ? inWeekOrder([...prev.daysOfWeek, day])
        : prev.daysOfWeek.filter((d) => d !== day),
    }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!values.name.trim()) {
      setError("Enter a course name.");
      return;
    }
    const start = parseTimeOfDay(values.startTime);
    const end = parseTimeOfDay(values.endTime);
    if (scheduled && start && end && compareTimesOfDay(end, start) <= 0) {
      setError("End time must be after start time.");
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const input = {
        name: values.name.trim(),
        code: values.code.trim() || null,
        instructor: values.instructor.trim() || null,
        location: values.location.trim() || null,
        schedule: scheduled
          ? { days: values.daysOfWeek, start: values.startTime, end: values.endTime }
          : null,
      };
      const result = course ? await updateCourse(course.id, input) : await createCourse(input);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onSaved();
      onOpenChange(false);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{course ? "Edit course" : "Add course"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="course-name">Course name</Label>
            <Input
              id="course-name"
              required
              value={values.name}
              placeholder="e.g. Web Applications"
              onChange={(e) => setValues({ ...values, name: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="course-code">Code (optional)</Label>
              <Input
                id="course-code"
                value={values.code}
                placeholder="e.g. CS 201"
                onChange={(e) => setValues({ ...values, code: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="course-instructor">Instructor</Label>
              <Input
                id="course-instructor"
                value={values.instructor}
                onChange={(e) => setValues({ ...values, instructor: e.target.value })}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="course-location">Location</Label>
            <Input
              id="course-location"
              value={values.location}
              placeholder="e.g. Ferguson 201"
              onChange={(e) => setValues({ ...values, location: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="course-start-hours">Start time</Label>
              <TimeInput
                id="course-start"
                disabled={!scheduled}
                value={values.startTime}
                onChange={(startTime) => setValues({ ...values, startTime })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="course-end-hours">End time</Label>
              <TimeInput
                id="course-end"
                disabled={!scheduled}
                value={values.endTime}
                onChange={(endTime) => setValues({ ...values, endTime })}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <span className="text-sm font-medium">Days (optional)</span>
            {WEEKDAYS.map((day) => (
              <div key={day} className="flex items-center gap-1.5">
                <Checkbox
                  id={`course-day-${day}`}
                  checked={values.daysOfWeek.includes(day)}
                  onCheckedChange={(checked) => toggleDay(day, checked === true)}
                />
                <Label htmlFor={`course-day-${day}`}>{weekdayShortLabel(day)}</Label>
              </div>
            ))}
          </div>

          {!scheduled && (
            <p className="text-xs text-muted-foreground">
              No meeting days: this course is saved without set times and is not drawn on the
              Schedule. Pick days to set them.
            </p>
          )}

          {error && <p className="text-sm text-destructive">{error}</p>}

          <DialogFooter>
            <Button type="submit" disabled={submitting}>
              {course ? "Save" : "Add course"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
