/** What a server action that can refuse answers with. */
export type ActionResult = { ok: true } | { ok: false; error: string };
