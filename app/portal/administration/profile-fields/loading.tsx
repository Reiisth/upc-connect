import { AdministrationTableSkeleton } from "../AdministrationSkeleton";

export default function Loading() {
  return <AdministrationTableSkeleton label="profile fields" columns={8} actionWidth="w-72" mobileCards={false} />;
}
