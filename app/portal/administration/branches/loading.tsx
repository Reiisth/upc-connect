import { AdministrationTableSkeleton } from "../AdministrationSkeleton";

export default function Loading() {
  return <AdministrationTableSkeleton label="branches" columns={5} actionWidth="w-28" />;
}
