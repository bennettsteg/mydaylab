"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import {
  AssignmentForm,
  type AssignmentFormValues,
  type CourseOption,
} from "@/components/student/assignments/AssignmentForm";
import { Button, buttonVariants } from "@/components/ui/button";
import { newAssignmentValues } from "@/lib/student/assignments/list";

export function AddAssignmentButton({
  courses,
  timeZone,
  showTimeZoneHint,
}: {
  courses: CourseOption[];
  timeZone: string;
  showTimeZoneHint: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<AssignmentFormValues>(
    newAssignmentValues(courses, null, new Date(), timeZone),
  );

  if (courses.length === 0) {
    return (
      <Link href="/student/courses" className={buttonVariants({ size: "lg", className: "h-10 px-4" })}>
        Add a course first
      </Link>
    );
  }

  return (
    <>
      <Button
        type="button"
        size="lg"
        className="h-10 px-4 font-semibold"
        onClick={() => {
          setValues(newAssignmentValues(courses, null, new Date(), timeZone));
          setOpen(true);
        }}
      >
        Add assignment
      </Button>
      <AssignmentForm
        open={open}
        onOpenChange={setOpen}
        courses={courses}
        initialValues={values}
        timeZone={timeZone}
        showTimeZoneHint={showTimeZoneHint}
        onSaved={() => router.refresh()}
      />
    </>
  );
}
