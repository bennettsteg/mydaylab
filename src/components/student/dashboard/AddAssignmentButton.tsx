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
import { DEFAULT_DUE_TIME } from "@/lib/student/assignments/list";
import { localDate } from "@/lib/time";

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
  const [values, setValues] = useState<AssignmentFormValues>(blank(courses, timeZone));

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
          setValues(blank(courses, timeZone));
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

function blank(courses: CourseOption[], timeZone: string): AssignmentFormValues {
  return {
    title: "",
    courseId: courses.length === 1 ? courses[0].id : "",
    day: localDate(new Date(), timeZone),
    time: DEFAULT_DUE_TIME,
    notes: "",
  };
}
