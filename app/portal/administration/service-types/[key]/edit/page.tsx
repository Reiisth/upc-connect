import { FormSection } from "@/components/ui/form-section";
import { CalendarDays } from "lucide-react";
import { compactFormActions, compactFormSection } from "@/components/ui/compact-form-styles";
import Loading from "./loading";
import { Suspense } from "react";
import Link from "next/link";

import { notFound } from "next/navigation";
import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { FormActions } from "@/components/ui/form-actions";
import { Button } from "@/components/ui/button";
import { requireAdministrationPermission } from "../../../access";
import { createAdminClient } from "@/lib/supabase/admin";
import { updateServiceType } from "../../actions";
export default function EditPage({params}:{params:Promise<{key:string}>}){ return <Suspense fallback={<Loading />}><Content params={params}/></Suspense>; }
async function Content({params}:{params:Promise<{key:string}>}){ await requireAdministrationPermission("service_types.manage"); const {key}=await params; const admin=createAdminClient(); const {data,error}=await admin.from("service_types").select("key,name,is_active").eq("key",key).maybeSingle(); if(error)throw new Error("Unable to load service type."); if(!data)notFound(); return <PageContainer className="max-w-3xl"><PageHeader backHref="/portal/administration/service-types" backLabel="Back to Service Types" inTopBar title="Edit Service Type"/><form action={updateServiceType.bind(null,data.key)}><FormSection title="Service Type Information" icon={<CalendarDays />} className={compactFormSection}><FormField label="Service Type Name" htmlFor="name" required description={`Key: ${data.key}${data.is_active ? "" : " (Inactive)"}`}><Input id="name" name="name" required maxLength={120} defaultValue={data.name}/></FormField><FormActions className={compactFormActions}><Button asChild variant="outline"><Link href="/portal/administration/service-types">Cancel</Link></Button><Button type="submit">Save Changes</Button></FormActions></FormSection></form></PageContainer>; }
