import { AdministrationFormSkeleton } from "../../AdministrationSkeleton";

export default function Loading() {
  return <AdministrationFormSkeleton label="add branch" fields={[2, 1, 1, 2, 1, 1, 1]} />;
}
