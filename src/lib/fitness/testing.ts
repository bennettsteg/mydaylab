export const NON_ID_VALUES = [undefined, null, {}, { not: "" }, ""] as unknown as string[];

export async function serialisedPage(page: Promise<unknown>): Promise<string> {
  return JSON.stringify(await page);
}
