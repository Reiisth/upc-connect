import { AdministrationTableSkeleton } from "../AdministrationSkeleton";

export default function Loading() {
  return <AdministrationTableSkeleton label="service types" columns={4} actionWidth="w-40" />;
}
