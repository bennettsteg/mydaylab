export function formatPercent(value: number | null, digits = 0): string {
  if (value === null) return "—";
  const factor = 10 ** digits;
  return `${Math.round(value * factor) / factor}%`;
}

export function formatUpToTwoDecimals(value: number): string {
  return String(Math.round(value * 100) / 100);
}
