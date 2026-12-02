import { render, screen, waitFor, within } from "@/__tests__/utils/test-utils";
import userEvent from "@testing-library/user-event";
import UserInviteRequestsTab from "@/components/Admin/UserInviteRequestsTab";
import { UPDATE_USER_INVITE_STATUS } from "@/graphql/mutations";
import type { InviteRequest } from "@/types/admin";

jest.mock("sonner", () => ({ toast: { success: jest.fn(), error: jest.fn() } }));

const invites: InviteRequest[] = Array.from({ length: 12 }, (_, i) => ({
  _id: `inv-${i}`,
  email: `person${String(i).padStart(2, "0")}@example.org`,
  joined: `2026-10-${String(i + 1).padStart(2, "0")}T12:00:00Z`,
  status: i === 0 ? "1" : i === 1 ? "2" : "4",
  signedUp: false,
}));

const rows = () => screen.getAllByRole("row").slice(1);

describe("UserInviteRequestsTab", () => {
  it("shows the counts and the first page, newest request first", () => {
    render(<UserInviteRequestsTab data={invites} onRefresh={jest.fn()} />);
    expect(screen.getByRole("heading", { name: "Invitation Requests" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "All 12" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Pending 1" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Accepted 10" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Declined 1" })).toBeInTheDocument();
    expect(rows()).toHaveLength(10);
    expect(rows()[0]).toHaveTextContent("Oct 12, 2026");
    expect(rows()[9]).toHaveTextContent("Oct 3, 2026");
    expect(screen.getByRole("columnheader", { name: /joined/i })).toHaveAttribute(
      "aria-sort",
      "descending"
    );
    expect(screen.getByRole("navigation", { name: "Invitation pages" })).toHaveTextContent(
      "Showing 1–10 of 12"
    );
    expect(screen.getByRole("button", { name: /previous/i })).toBeDisabled();
  });

  it("pages through the requests", async () => {
    const user = userEvent.setup();
    render(<UserInviteRequestsTab data={invites} onRefresh={jest.fn()} />);
    await user.click(screen.getByRole("button", { name: /next/i }));
    expect(rows()).toHaveLength(2);
    expect(screen.getByRole("navigation", { name: "Invitation pages" })).toHaveTextContent(
      "Showing 11–12 of 12"
    );
    expect(screen.getByRole("button", { name: /next/i })).toBeDisabled();
  });

  it("searches by email and says when nothing matches", async () => {
    const user = userEvent.setup();
    render(<UserInviteRequestsTab data={invites} onRefresh={jest.fn()} />);
    await user.type(screen.getByLabelText("Search by email"), "person07");
    expect(rows()).toHaveLength(1);
    expect(rows()[0]).toHaveTextContent("person07@example.org");
    await user.clear(screen.getByLabelText("Search by email"));
    await user.type(screen.getByLabelText("Search by email"), "nobody");
    expect(screen.getByText(/no requests match/i)).toBeInTheDocument();
  });

  it("sorts by a column and flips the order on a second click", async () => {
    const user = userEvent.setup();
    render(<UserInviteRequestsTab data={invites} onRefresh={jest.fn()} />);
    const joined = screen.getByRole("button", { name: /^joined/i });
    await user.click(joined);
    expect(joined.closest("th")).toHaveAttribute("aria-sort", "ascending");
    expect(rows()[0]).toHaveTextContent("Oct 1, 2026");

    const email = screen.getByRole("button", { name: /^email/i });
    await user.click(email);
    expect(email.closest("th")).toHaveAttribute("aria-sort", "ascending");
    expect(rows()[0]).toHaveTextContent("person00@example.org");

    // Coming back to the date starts from the newest again.
    await user.click(joined);
    expect(joined.closest("th")).toHaveAttribute("aria-sort", "descending");
    expect(rows()[0]).toHaveTextContent("Oct 12, 2026");
  });

  it("filters by status, with search on top, and back to all", async () => {
    const user = userEvent.setup();
    render(<UserInviteRequestsTab data={invites} onRefresh={jest.fn()} />);

    await user.click(screen.getByRole("button", { name: "Pending 1" }));
    expect(screen.getByRole("button", { name: "Pending 1" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    expect(screen.getByRole("button", { name: "All 12" })).toHaveAttribute("aria-pressed", "false");
    expect(rows()).toHaveLength(1);
    expect(rows()[0]).toHaveTextContent("person00@example.org");

    await user.click(screen.getByRole("button", { name: "Accepted 10" }));
    expect(rows()).toHaveLength(10);
    expect(screen.getByRole("navigation", { name: "Invitation pages" })).toHaveTextContent(
      "Showing 1–10 of 10"
    );
    await user.type(screen.getByLabelText("Search by email"), "person01");
    expect(screen.getByText("No accepted requests match “person01”.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "All 12" }));
    expect(rows()).toHaveLength(1);
    expect(rows()[0]).toHaveTextContent("person01@example.org");
  });

  it("goes back to the first page when the filter changes", async () => {
    const user = userEvent.setup();
    render(<UserInviteRequestsTab data={invites} onRefresh={jest.fn()} />);
    await user.click(screen.getByRole("button", { name: /next/i }));
    await user.click(screen.getByRole("button", { name: "Accepted 10" }));
    expect(screen.getByRole("navigation", { name: "Invitation pages" })).toHaveTextContent(
      "Showing 1–10 of 10"
    );
  });

  it("says when a status has no requests", async () => {
    const user = userEvent.setup();
    render(
      <UserInviteRequestsTab data={invites.filter((i) => i.status !== "2")} onRefresh={jest.fn()} />
    );
    await user.click(screen.getByRole("button", { name: "Declined 0" }));
    expect(screen.getByText("No declined requests.")).toBeInTheDocument();
  });

  it("asks before declining, and sends the decline only after confirming", async () => {
    const user = userEvent.setup();
    const onRefresh = jest.fn().mockResolvedValue(undefined);
    const decline = {
      request: {
        query: UPDATE_USER_INVITE_STATUS,
        variables: { userId: "inv-0", inviteStatus: "2" },
      },
      result: jest.fn(() => ({ data: { sendUserInviteApproval: { code: "SUCCESS" } } })),
    };
    render(<UserInviteRequestsTab data={invites} onRefresh={onRefresh} />, { mocks: [decline] });

    await user.click(screen.getByRole("button", { name: "Pending 1" }));
    const row = within(rows()[0]!);
    await user.click(row.getByRole("button", { name: "Decline" }));
    const confirm = await screen.findByRole("alertdialog");
    expect(confirm).toHaveTextContent("person00@example.org won’t get an invite");
    await user.click(within(confirm).getByRole("button", { name: "Cancel" }));
    expect(decline.result).not.toHaveBeenCalled();

    await user.click(row.getByRole("button", { name: "Decline" }));
    await user.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Decline" })
    );
    await waitFor(() => expect(decline.result).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(onRefresh).toHaveBeenCalled());
  });
});
