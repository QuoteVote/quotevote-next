/**
 * Staff roles (#616). The API stores them as flags on the user; a member can hold several,
 * and an admin can do everything a moderator or invite approver can.
 */
export type StaffRole = "admin" | "moderator" | "inviteApprover";

/** The role flags as the login response and `User` carry them (`null` when hidden). */
export interface StaffRoleFlags {
  admin?: boolean | null;
  isModerator?: boolean | null;
  isInviteApprover?: boolean | null;
}
