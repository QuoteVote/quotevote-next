/**
 * Staff roles in the frontend (#616): which staff links and pages a member is offered.
 * Admins hold every role, as in the API's hasRole.
 */
import { hasStaffRole } from "@/lib/auth/staffRoles";

describe("hasStaffRole", () => {
  it("gives an admin every role", () => {
    const admin = { admin: true };
    expect(hasStaffRole(admin, "admin")).toBe(true);
    expect(hasStaffRole(admin, "moderator")).toBe(true);
    expect(hasStaffRole(admin, "inviteApprover")).toBe(true);
  });

  it("gives a moderator only moderation", () => {
    const moderator = { admin: false, isModerator: true, isInviteApprover: false };
    expect(hasStaffRole(moderator, "moderator")).toBe(true);
    expect(hasStaffRole(moderator, "inviteApprover")).toBe(false);
    expect(hasStaffRole(moderator, "admin")).toBe(false);
  });

  it("gives an invite approver only the invite queue", () => {
    const approver = { isInviteApprover: true };
    expect(hasStaffRole(approver, "inviteApprover")).toBe(true);
    expect(hasStaffRole(approver, "moderator")).toBe(false);
    expect(hasStaffRole(approver, "admin")).toBe(false);
  });

  it("gives members, hidden flags and signed-out visitors nothing", () => {
    expect(hasStaffRole({}, "moderator")).toBe(false);
    expect(
      hasStaffRole({ admin: null, isModerator: null, isInviteApprover: null }, "moderator")
    ).toBe(false);
    expect(hasStaffRole(null, "admin")).toBe(false);
    expect(hasStaffRole(undefined, "inviteApprover")).toBe(false);
  });
});
