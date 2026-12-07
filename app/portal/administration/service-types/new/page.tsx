import { FormSection } from "@/components/ui/form-section";
import { CalendarDays } from "lucide-react";
import { compactFormActions, compactFormSection } from "@/components/ui/compact-form-styles";
import Loading from "./loading";
import { Suspense } from "react";
import Link from "next/link";

import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { FormActions } from "@/components/ui/form-actions";
import { Button } from "@/components/ui/button";
import { requireAdministrationPermission } from "../../access";
import { createServiceType } from "../actions";
export default function NewPage(){ return <Suspense fallback={<Loading />}><Content/></Suspense>; }
async function Content(){ await requireAdministrationPermission("service_types.manage"); return <PageContainer className="max-w-3xl"><PageHeader backHref="/portal/administration/service-types" backLabel="Back to Service Types" inTopBar title="Add Service Type"/><form action={createServiceType}><FormSection title="Service Type Information" icon={<CalendarDays />} className={compactFormSection}><FormField label="Service Type Name" htmlFor="name" required description="The name generates a permanent key."><Input id="name" name="name" required maxLength={120}/></FormField><FormActions className={compactFormActions}><Button asChild variant="outline"><Link href="/portal/administration/service-types">Cancel</Link></Button><Button type="submit">Create Service Type</Button></FormActions></FormSection></form></PageContainer>; }
