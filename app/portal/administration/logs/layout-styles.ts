export const logWorkspace = "grid h-full min-h-0 grid-rows-[auto_auto_minmax(0,1fr)] gap-4";

export function logColumns(showBranch: boolean) {
  return showBranch
    ? "sm:grid-cols-[10rem_minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_1rem]"
    : "sm:grid-cols-[10rem_minmax(0,2fr)_minmax(0,1fr)_1rem]";
}
