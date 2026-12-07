import { CompactFormSkeleton } from "@/components/ui/compact-form-skeleton";

export default function Loading() {
  return <CompactFormSkeleton label="edit member profile" fields={[1, 1, 1, 1, 1, 1, 1, 1]} sections={2} />;
}
