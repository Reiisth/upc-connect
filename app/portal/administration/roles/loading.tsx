import { AdministrationTableSkeleton } from "../AdministrationSkeleton";

export default function Loading() {
  return <AdministrationTableSkeleton label="roles" columns={7} actionWidth="w-24" />;
}
