import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import { asId } from "@/lib/ids";

import { completeAssignment, createAssignment, updateAssignment } from "./mutations";

const STAMP = `${process.pid}-${Date.now()}`;
const ME = `assignments-test-me-${STAMP}`;
const OTHER = `assignments-test-other-${STAMP}`;
let myCourse: string;
let myOtherCourse: string;
let theirCourse: string;

const due = "2026-10-30T03:59:00.000Z";

beforeAll(async () => {
  await prisma.user.create({ data: { id: ME } });
  await prisma.user.create({ data: { id: OTHER } });
  myCourse = (await prisma.course.create({ data: { userId: ME, name: "Web Applications", daysOfWeek: ["MONDAY"], startTime: "09:00", endTime: "10:00" } })).id;
  myOtherCourse = (await prisma.course.create({ data: { userId: ME, name: "Databases", daysOfWeek: ["MONDAY"], startTime: "09:00", endTime: "10:00" } })).id;
  theirCourse = (await prisma.course.create({ data: { userId: OTHER, name: "Theirs", daysOfWeek: ["MONDAY"], startTime: "09:00", endTime: "10:00" } })).id;
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: [ME, OTHER] } } });
});

describe("createAssignment", () => {
  it("stores an Assignment under one of the student's own Courses", async () => {
    const id = await createAssignment(ME, {
      title: "  Responsive layout lab ",
      courseId: myCourse,
      dueAtIso: due,
      notes: "Bring laptop",
    });

    const saved = await prisma.assignment.findUniqueOrThrow({ where: { id } });
    expect(saved).toMatchObject({
      userId: ME,
      courseId: myCourse,
      title: "Responsive layout lab",
      notes: "Bring laptop",
    });
    expect(saved.dueAt.toISOString()).toBe(due);
  });

  it("refuses a Course the student does not own, and a missing one", async () => {
    await expect(
      createAssignment(ME, { title: "Sneaky", courseId: theirCourse, dueAtIso: due }),
    ).rejects.toThrow(/course/i);
    await expect(
      createAssignment(ME, { title: "Orphan", courseId: "", dueAtIso: due }),
    ).rejects.toThrow(/course/i);
    expect(await prisma.assignment.count({ where: { title: { in: ["Sneaky", "Orphan"] } } })).toBe(0);
  });

  it("refuses a blank title", async () => {
    await expect(
      createAssignment(ME, { title: "   ", courseId: myCourse, dueAtIso: due }),
    ).rejects.toThrow(/title/i);
  });
});

describe("updateAssignment", () => {
  it("changes the title, Course, due time and notes", async () => {
    const id = await createAssignment(ME, { title: "Draft", courseId: myCourse, dueAtIso: due });

    await updateAssignment(ME, id, {
      title: "Final",
      courseId: myOtherCourse,
      dueAtIso: "2026-11-02T04:59:00.000Z",
      notes: null,
    });

    const saved = await prisma.assignment.findUniqueOrThrow({ where: { id } });
    expect(saved).toMatchObject({ title: "Final", courseId: myOtherCourse, notes: null });
    expect(saved.dueAt.toISOString()).toBe("2026-11-02T04:59:00.000Z");
  });

  it("cannot move an Assignment into another student's Course", async () => {
    const id = await createAssignment(ME, { title: "Stay", courseId: myCourse, dueAtIso: due });
    await expect(
      updateAssignment(ME, id, { title: "Stay", courseId: theirCourse, dueAtIso: due }),
    ).rejects.toThrow(/course/i);
    expect((await prisma.assignment.findUniqueOrThrow({ where: { id } })).courseId).toBe(myCourse);
  });

  it("leaves another student's Assignment alone", async () => {
    const theirs = await prisma.assignment.create({
      data: { userId: OTHER, courseId: theirCourse, title: "Theirs", dueAt: new Date(due) },
    });
    expect(
      await updateAssignment(ME, asId(theirs.id), { title: "Hacked", courseId: myCourse, dueAtIso: due }),
    ).toBe(false);
    expect((await prisma.assignment.findUniqueOrThrow({ where: { id: theirs.id } })).title).toBe(
      "Theirs",
    );
  });
});

describe("completeAssignment", () => {
  it("permanently deletes the Assignment", async () => {
    const id = await createAssignment(ME, { title: "Done soon", courseId: myCourse, dueAtIso: due });
    await completeAssignment(ME, id);
    expect(await prisma.assignment.findUnique({ where: { id } })).toBeNull();
  });

  it("does not delete another student's Assignment", async () => {
    const theirs = await prisma.assignment.create({
      data: { userId: OTHER, courseId: theirCourse, title: "Theirs 2", dueAt: new Date(due) },
    });
    expect(await completeAssignment(ME, asId(theirs.id))).toBe(false);
    expect(await prisma.assignment.findUnique({ where: { id: theirs.id } })).not.toBeNull();
  });
});
