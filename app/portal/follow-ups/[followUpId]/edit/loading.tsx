import { CompactFormSkeleton } from "@/components/ui/compact-form-skeleton";

export default function Loading() {
  return <CompactFormSkeleton label="edit follow-up" fields={[1, 1, 1, 1, 1, 1, 2]} notes />;
}
