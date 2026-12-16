/** Temporary presentation filter. Unset the public variable and restart/rebuild to restore live views. */
export function recordsCutoff(): string | null {
  const value = process.env.NEXT_PUBLIC_UPC_RECORDS_THROUGH;
  if (!value) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000-") ||
      new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) !== value) {
    throw new Error("NEXT_PUBLIC_UPC_RECORDS_THROUGH must be a valid YYYY-MM-DD date.");
  }
  return value;
}

export function cutoffDate(date: string): string {
  const cutoff = recordsCutoff();
  return cutoff && date > cutoff ? cutoff : date;
}

export function cutoffExclusiveInstant(): string | null {
  const cutoff = recordsCutoff();
  return cutoff ? new Date(Date.parse(`${cutoff}T00:00:00+08:00`) + 86400000).toISOString() : null;
}
