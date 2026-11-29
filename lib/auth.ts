import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isStaffRole, type StaffRole } from "@/lib/staff-roles";

export const getCurrentUser = cache(async function getCurrentUser() {
  const supabase = await createClient();

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return null;
  }

  return user;
});

// React cache shares this read within one server request only. Never persist
// account state across requests: archive/restore must affect the next request.
export const getActiveAccount = cache(async function getActiveAccount() {
  const user = await getCurrentUser();
  if (!user) return null;

  const { data: profile, error } = await createAdminClient()
    .from("profiles")
    .select("id, archived_at, display_name")
    .eq("id", user.id)
    .maybeSingle();

  if (error || !profile || profile.archived_at !== null) return null;
  return { user, profile };
});

export async function requireActiveAccount() {
  if (!await getCurrentUser()) redirect("/login");
  const account = await getActiveAccount();
  if (!account) redirect("/access-denied");
  return account;
}

type ActiveAccountRole = {
  roleId: string;
  key: string;
  name: string | null;
  displayName: string | null;
};

// Permissions, branch scope and portal identity share role metadata within one
// request. The exported entry validates the active actor before cache reuse.
const loadActiveAccountRoles = cache(async (userId: string): Promise<ActiveAccountRole[]> => {
  const { data, error } = await createAdminClient()
    .from("user_roles")
    .select("role_id, roles!inner(key, name, display_name, is_active)")
    .eq("user_id", userId);
  if (error) throw new Error("Unable to verify account roles.");
  return (data ?? []).flatMap(link => {
    const role = Array.isArray(link.roles) ? link.roles[0] : link.roles;
    return role?.is_active === true && role.key && link.role_id
      ? [{ roleId: link.role_id as string, key: role.key as string,
          name: role.name as string | null, displayName: role.display_name as string | null }]
      : [];
  });
});

export async function getCurrentUserRoleLinks(userId?: string): Promise<ActiveAccountRole[]> {
  const account = await getActiveAccount();
  if (!account || (userId && userId !== account.user.id)) return [];
  return loadActiveAccountRoles(account.user.id);
}

export async function getCurrentUserRoles(userId?: string) {
  return (await getCurrentUserRoleLinks(userId))
    .map(role => role.name).filter((name): name is string => Boolean(name));
}

export async function requireStaff() {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/staff/login");
  }

  const staffRole = await getCurrentStaffRole(user.id);

  if (!staffRole) {
    redirect("/access-denied");
  }

  return {
    user,
    staffRole,
  };
}

export async function getCurrentStaffRole(
  userId: string,
): Promise<StaffRole | null> {
  const roles = await getCurrentUserRoles(userId);
  const staffRoles = roles.filter(isStaffRole);

  // A member role may coexist with one staff role, but multiple staff roles
  // are invalid and must not receive Staff Portal access.
  return staffRoles.length === 1 ? staffRoles[0] : null;
}

export async function requireRole(role: StaffRole) {
  const { user, staffRole } = await requireStaff();

  if (staffRole !== role) {
    redirect("/access-denied");
  }

  return { user, staffRole };
}
