export function hasPermission(grantedPermissions, requestedPermission) {
  return Array.isArray(grantedPermissions)
    && typeof requestedPermission === "string"
    && grantedPermissions.includes(requestedPermission);
}
