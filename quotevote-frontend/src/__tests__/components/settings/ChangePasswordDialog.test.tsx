/**
 * Change Password in Settings (#595 review), as its own option under Account. Since
 * #748 it asks for the current password, follows the reset page's rules, and signs
 * in again with the new password, because a new password ends earlier sign-ins.
 */
import { render, screen, fireEvent, waitFor } from "@/__tests__/utils/test-utils";
import ChangePasswordDialog from "@/components/settings/ChangePasswordDialog";
import { UPDATE_USER } from "@/graphql/mutations";
import { toast } from "sonner";

jest.mock("sonner", () => ({
  toast: Object.assign(jest.fn(), { success: jest.fn(), error: jest.fn() }),
}));

const updatedUser = {
  _id: "user-1",
  username: "testuser",
  email: "test@example.com",
  name: "Test User",
  avatar: null,
  admin: false,
  accountStatus: "active",
  themePreference: "light",
  contributorBadge: false,
};

const CURRENT = "Old-password-1";
const NEW = "Brand-new-pass1";

const passwordMock = (password: string, currentPassword = CURRENT) => ({
  request: {
    query: UPDATE_USER,
    variables: { user: { _id: "user-1", password, currentPassword } },
  },
  result: { data: { updateUser: updatedUser } },
});

const loginResponse = (ok: boolean, body: Record<string, unknown>) =>
  Promise.resolve({
    ok,
    status: ok ? 200 : 401,
    headers: { get: () => "application/json" },
    json: () => Promise.resolve(body),
  });

const open = () => {
  fireEvent.click(screen.getByRole("button", { name: "Change password" }));
};

const fill = (password: string, confirm = password, current = CURRENT) => {
  fireEvent.change(screen.getByLabelText("Current password"), { target: { value: current } });
  fireEvent.change(screen.getByLabelText("New password"), { target: { value: password } });
  fireEvent.change(screen.getByLabelText("Confirm new password"), { target: { value: confirm } });
};

const submit = () => {
  fireEvent.click(
    screen.getByRole("dialog").querySelector('button[type="submit"]') as HTMLButtonElement
  );
};

describe("ChangePasswordDialog", () => {
  const fetchMock = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    fetchMock.mockReset();
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  it("opens a labelled dialog with current, new and confirm fields", () => {
    render(<ChangePasswordDialog userId="user-1" username="testuser" />);
    open();
    expect(screen.getByRole("dialog", { name: "Change password" })).toBeInTheDocument();
    expect(screen.getByLabelText("Current password")).toHaveAttribute("type", "password");
    expect(screen.getByLabelText("Current password")).toHaveAttribute(
      "autocomplete",
      "current-password"
    );
    expect(screen.getByLabelText("New password")).toHaveAttribute("type", "password");
    expect(screen.getByLabelText("New password")).toHaveAttribute("autocomplete", "new-password");
    expect(screen.getByLabelText("Confirm new password")).toHaveAttribute(
      "autocomplete",
      "new-password"
    );
  });

  it("keeps the 8-character minimum", async () => {
    render(<ChangePasswordDialog userId="user-1" username="testuser" />);
    open();
    fill("short");
    submit();
    expect(await screen.findByText("Password must be at least 8 characters")).toBeInTheDocument();
    expect(screen.getByLabelText("New password")).toHaveAttribute("aria-invalid", "true");
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("needs both entries to match", async () => {
    render(<ChangePasswordDialog userId="user-1" username="testuser" />);
    open();
    fill("Long-enough-1", "Long-enough-2");
    submit();
    expect(await screen.findByText("Passwords don't match")).toBeInTheDocument();
    expect(screen.getByLabelText("Confirm new password")).toHaveAttribute("aria-invalid", "true");
  });

  it("needs the current password (#748)", async () => {
    render(<ChangePasswordDialog userId="user-1" username="testuser" />);
    open();
    fill(NEW, NEW, "");
    submit();
    expect(await screen.findByText("Enter your current password")).toBeInTheDocument();
    expect(screen.getByLabelText("Current password")).toHaveAttribute("aria-invalid", "true");
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("follows the reset page's rule: upper and lower case and a number (#748)", async () => {
    render(<ChangePasswordDialog userId="user-1" username="testuser" />);
    open();
    fill("alllowercase");
    submit();
    expect(
      await screen.findByText("Use upper and lower case letters and a number")
    ).toBeInTheDocument();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("sends the current and new password, signs in again with the new one, then closes", async () => {
    fetchMock.mockReturnValue(
      loginResponse(true, { accessToken: "new-access", refreshToken: "new-refresh" })
    );
    render(<ChangePasswordDialog userId="user-1" username="testuser" />, {
      mocks: [passwordMock(NEW)],
    });
    open();
    fill(NEW);
    submit();
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Password changed. Other devices are signed out.")
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/auth\/login$/);
    expect(JSON.parse(init.body)).toEqual({ username: "testuser", password: NEW });
    expect(localStorage.setItem).toHaveBeenCalledWith("token", "new-access");
    expect(localStorage.setItem).toHaveBeenCalledWith("refreshToken", "new-refresh");
  });

  it("says to sign in again when signing in with the new password fails", async () => {
    fetchMock.mockReturnValue(loginResponse(false, { message: "nope" }));
    render(<ChangePasswordDialog userId="user-1" username="testuser" />, {
      mocks: [passwordMock(NEW)],
    });
    open();
    fill(NEW);
    submit();
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        "Password changed. Sign in again with your new password when asked."
      )
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("shows a wrong current password on that field (#748)", async () => {
    render(<ChangePasswordDialog userId="user-1" username="testuser" />, {
      mocks: [
        {
          request: passwordMock(NEW).request,
          result: { errors: [{ message: "Current password is incorrect" }] },
        },
      ],
    });
    open();
    fill(NEW);
    submit();
    expect(await screen.findByText("Current password is incorrect")).toBeInTheDocument();
    expect(screen.getByLabelText("Current password")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("shows a server error on the field and stays open", async () => {
    render(<ChangePasswordDialog userId="user-1" username="testuser" />, {
      mocks: [
        {
          request: passwordMock(NEW).request,
          result: { errors: [{ message: "Something went wrong" }] },
        },
      ],
    });
    open();
    fill(NEW);
    submit();
    await waitFor(() =>
      expect(screen.getByLabelText("New password")).toHaveAttribute("aria-invalid", "true")
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("shows and hides all three passwords with one toggle", () => {
    render(<ChangePasswordDialog userId="user-1" username="testuser" />);
    open();
    const toggle = screen.getByRole("button", { name: "Show password" });
    expect(toggle).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(toggle);
    expect(screen.getByLabelText("Current password")).toHaveAttribute("type", "text");
    expect(screen.getByLabelText("New password")).toHaveAttribute("type", "text");
    expect(screen.getByLabelText("Confirm new password")).toHaveAttribute("type", "text");
    expect(screen.getByRole("button", { name: "Hide password" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
  });

  it("returns focus to Change password when it closes", async () => {
    render(<ChangePasswordDialog userId="user-1" username="testuser" />);
    open();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Change password" })).toHaveFocus()
    );
  });

  it("is unavailable until the account is loaded", () => {
    render(<ChangePasswordDialog userId="" username="" />);
    expect(screen.getByRole("button", { name: "Change password" })).toBeDisabled();
  });

  it("clears what was typed when cancelled", () => {
    render(<ChangePasswordDialog userId="user-1" username="testuser" />);
    open();
    fill("half-typed-pass");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    open();
    expect(screen.getByLabelText("Current password")).toHaveValue("");
    expect(screen.getByLabelText("New password")).toHaveValue("");
    expect(screen.getByLabelText("Confirm new password")).toHaveValue("");
  });
});
