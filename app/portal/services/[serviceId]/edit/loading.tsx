import { CompactFormSkeleton } from "@/components/ui/compact-form-skeleton";

export default function Loading() {
  return <CompactFormSkeleton label="edit service" fields={[2, 1, 1, 1, 2, 2]} notes />;
}
