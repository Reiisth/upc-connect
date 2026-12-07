import { BAPTISM_TYPES, type BaptismType } from "@/app/portal/baptisms/types";
import { hasPermission, type PermissionCollection } from "@/lib/permissions";

/** Call after checking baptisms.view. Read-only assignments retain both types. */
export function getBaptismViewTypes(permissions: PermissionCollection): readonly BaptismType[] {
  const managedTypes = BAPTISM_TYPES.filter(type =>
    hasPermission(permissions, `baptisms.${type}.create`) ||
    hasPermission(permissions, `baptisms.${type}.update`),
  );
  return managedTypes.length ? managedTypes : BAPTISM_TYPES;
}
