import { Suspense, type ReactNode } from "react";
import { getCurrentUserPermissions } from "@/lib/permissions-server";
import AccountsTabs from "./AccountsTabs";
import Loading from "./loading";

export default function AccountsLayout({ children }: { children: ReactNode }) {
  return <Suspense fallback={<Loading />}><AccountsLayoutContent>{children}</AccountsLayoutContent></Suspense>;
}

async function AccountsLayoutContent({ children }: { children: ReactNode }) {
  const permissions = await getCurrentUserPermissions();
  return <AccountsTabs permissions={permissions}>{children}</AccountsTabs>;
}
