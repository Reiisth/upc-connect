import { AdministrationTableSkeleton } from "../AdministrationSkeleton";

export default function Loading() {
  return <AdministrationTableSkeleton label="departments" columns={3} actionWidth="w-36" />;
}
