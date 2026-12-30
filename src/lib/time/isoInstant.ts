declare const isoInstantBrand: unique symbol;

export type IsoInstant = string & { readonly [isoInstantBrand]: true };

export function asIsoInstant(value: string): IsoInstant {
  return value as IsoInstant;
}

export function formatIsoInstant(instant: Date): IsoInstant {
  return instant.toISOString() as IsoInstant;
}

export function parseIsoInstant(value: unknown): IsoInstant | null {
  if (typeof value !== "string") return null;
  const instant = new Date(value);
  return Number.isNaN(instant.getTime()) ? null : formatIsoInstant(instant);
}

export function instantOf(value: IsoInstant): Date {
  return new Date(value);
}
