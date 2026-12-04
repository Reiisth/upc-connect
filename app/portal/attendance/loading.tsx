import { PageSkeleton } from "@/components/ui/page-skeleton";
import { ServicesSkeletonHeader } from "../services/ServicesSkeletonHeader";
export default function Loading() { return <PageSkeleton showHeader={false} kind="table" columns={5} label="attendance" introduction={<ServicesSkeletonHeader />} />; }
