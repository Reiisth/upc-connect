import { CompactFormSkeleton } from "@/components/ui/compact-form-skeleton";

export default function Loading() {
  return <CompactFormSkeleton label="new member" fields={[1, 1, 1, 1, 1, 1, 1, 1]} />;
}
