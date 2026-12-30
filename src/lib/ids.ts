declare const idBrand: unique symbol;

export type Id = string & { readonly [idBrand]: true };

/**
 * Whether a value a client sent as a row id is safe to put in a query. A server action's
 * argument types aren't checked at run time, and Prisma drops an `undefined` filter and reads
 * an object (`{}`, `{ not: "" }`) as filter operators, so `{ id, userId }` built from either
 * matches every row the user has. Check before the id reaches a query, and answer a value that
 * fails exactly as an id that doesn't exist.
 */
export function isId(value: unknown): value is Id {
  return typeof value === "string" && value !== "";
}

export function asId(value: string): Id {
  return value as Id;
}
