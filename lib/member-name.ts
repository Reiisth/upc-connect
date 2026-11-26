/** Use stored surnames when available; older name-only snapshots use their final name part. */
export function memberNameSortKey(fullName: string, lastName?: string | null): string {
  const name = fullName.trim();
  const surname = lastName?.trim() || name.split(/\s+/).pop() || "";
  return `${surname}, ${name}`;
}
