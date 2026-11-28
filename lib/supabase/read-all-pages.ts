import "server-only";

type PageResult<T> = {
  data: T[] | null;
  error: { message: string } | null;
};
const PAGE_SIZE = 500;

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
