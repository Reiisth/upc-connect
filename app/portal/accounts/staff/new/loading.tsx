import { CompactFormSkeleton } from "@/components/ui/compact-form-skeleton";

export default function Loading() {
  return <CompactFormSkeleton label="staff invitation" fields={[1, 1]} sections={2} />;
}
