import { Link2, Mail, UsersRound } from "lucide-react";
import { FormActions } from "@/components/ui/form-actions";
import { FormSection } from "@/components/ui/form-section";
import { PageContainer } from "@/components/ui/page-container";
import { Skeleton } from "@/components/ui/skeleton";
import { connectionGrid, connectionCard, memberProfilesDescription } from "./layout-styles";
import styles from "./connection-line.module.css";

export default function Loading() {
  return <PageContainer className="max-w-5xl">
    <p role="status" className="sr-only">Loading account connection…</p>
    <div aria-hidden="true" className="!mt-0 space-y-5">
      <div className={connectionGrid}>
        <FormSection className={connectionCard} title="Account" icon={<Mail />}>
          <div className="space-y-2">
            <Skeleton className="h-5 w-24" />
            <Skeleton className="h-11 w-full rounded-2xl md:h-9" />
          </div>
        </FormSection>
        <div className={styles.connector}>
          <span className={styles.track} />
          <span className={styles.middle}><Link2 className="size-4" /></span>
        </div>
        <FormSection className={connectionCard} title="Member Profiles" icon={<UsersRound />} description={memberProfilesDescription}>
          <div className="space-y-2">
            <Skeleton className="h-5 w-20" />
            <Skeleton className="h-11 w-full rounded-2xl md:h-9" />
            <Skeleton className="h-5 w-56 max-w-full" />
          </div>
          <Skeleton className="h-11 w-28 rounded-2xl md:h-8" />
        </FormSection>
      </div>
      <FormActions>
        <Skeleton className="h-11 w-full rounded-2xl sm:w-40 md:h-9" />
      </FormActions>
    </div>
  </PageContainer>;
}
