import { CompactFormSkeleton } from "@/components/ui/compact-form-skeleton";

export default function Loading() {
  return <CompactFormSkeleton label="follow-up form" fields={[1, 1, 1, 1, 1, 1, 1, 2]} notes />;
}
