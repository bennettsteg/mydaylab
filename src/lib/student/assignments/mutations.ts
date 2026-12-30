import { prisma } from "@/lib/db";
import { asId, type Id, isId } from "@/lib/ids";
import { instantOf, parseIsoInstant } from "@/lib/time";

export interface AssignmentInput {
  title: string;
  notes?: string | null;
  courseId: string;
  dueAtIso: string;
}

async function resolveAssignmentInput(userId: string, input: AssignmentInput) {
  if (!input.title.trim()) {
    throw new Error("Give this assignment a title.");
  }
  const course = isId(input.courseId)
    ? await prisma.course.findFirst({ where: { id: input.courseId, userId } })
    : null;
  if (!course) {
    throw new Error("Choose a course for this assignment.");
  }
  const dueAtIso = parseIsoInstant(input.dueAtIso);
  if (!dueAtIso) {
    throw new Error("Choose a due date and time.");
  }
  const dueAt = instantOf(dueAtIso);
  return { title: input.title.trim(), notes: input.notes?.trim() || null, courseId: course.id, dueAt };
}

export async function createAssignment(userId: string, input: AssignmentInput): Promise<Id> {
  const data = await resolveAssignmentInput(userId, input);
  const created = await prisma.assignment.create({ data: { ...data, userId } });
  return asId(created.id);
}

export async function updateAssignment(
  userId: string,
  id: Id,
  input: AssignmentInput,
): Promise<boolean> {
  const data = await resolveAssignmentInput(userId, input);
  const { count } = await prisma.assignment.updateMany({ where: { id, userId }, data });
  return count > 0;
}

export async function completeAssignment(userId: string, id: Id): Promise<boolean> {
  const { count } = await prisma.assignment.deleteMany({ where: { id, userId } });
  return count > 0;
}
