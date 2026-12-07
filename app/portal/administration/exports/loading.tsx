import { AdministrationFormSkeleton } from "../AdministrationSkeleton";

export default function Loading() {
  return <AdministrationFormSkeleton label="data exports" fields={[1, 1, 1, 1, 1]} wide branch />;
}
