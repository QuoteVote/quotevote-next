import type { StaffRole, StaffRoleFlags } from "@/types/staffRoles";

/*
 * Which staff pages and links a signed-in member should see (#616). This only decides what
 * the interface offers: the API checks every staff operation against the member's roles in
 * the database, whatever the browser shows.
 */

/** Whether `user` holds `role`. Admins hold every role, as in the API's `hasRole`. */
export function hasStaffRole(user: StaffRoleFlags | null | undefined, role: StaffRole): boolean {
  if (!user) return false;
  if (user.admin === true) return true;
  if (role === "moderator") return user.isModerator === true;
  if (role === "inviteApprover") return user.isInviteApprover === true;
  return false;
}
