/**
 * A server action's argument types aren't checked at run time, and Prisma drops an `undefined`
 * filter and reads an object (`{}`, `{ not: "" }`) as filter operators, so `{ id, userId }`
 * built from either matches every row the user has.
 */
export function isId(value: unknown): value is string {
  return typeof value === "string" && value !== "";
}
