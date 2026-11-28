import "server-only";

type PageResult<T> = {
  data: T[] | null;
  error: { message: string } | null;
};
const PAGE_SIZE = 500;

/** Primary-key lookups stay below URL-size and API row limits. */
export async function readIdBatches<T>(
  ids: readonly string[],
  read: (batch: string[]) => PromiseLike<PageResult<T>>,
): Promise<PageResult<T>> {
  const unique = [...new Set(ids)];
  const rows: T[] = [];
  for (let from = 0; from < unique.length; from += 100) {
    const { data, error } = await read(unique.slice(from, from + 100));
    if (error) return { data: null, error };
    rows.push(...data ?? []);
  }
  return { data: rows, error: null };
}

/** Read every row from an ordered PostgREST query without relying on its row cap. */
export async function readAllPages<T>(
  page: (from: number, to: number) => PromiseLike<PageResult<T>>,
  concurrency = 1,
): Promise<T[]> {
  if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > 4) {
    throw new Error("Invalid pagination concurrency.");
  }
  const rows: T[] = [];

  for (let from = 0; ; from += PAGE_SIZE * concurrency) {
    const pages = await Promise.all(Array.from({ length: concurrency }, (_, index) => {
      const start = from + index * PAGE_SIZE;
      return page(start, start + PAGE_SIZE - 1);
    }));
    for (const { error } of pages) if (error) throw new Error(error.message);
    for (const { data } of pages) {
      rows.push(...data ?? []);
      if (!data || data.length < PAGE_SIZE) return rows;
    }
  }
}
