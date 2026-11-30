/**
 * The Terms re-acceptance prompt (#723).
 */
import { act, fireEvent, render, screen, waitFor } from "@/__tests__/utils/test-utils";
import { TermsReacceptanceDialog } from "@/components/TermsReacceptanceDialog";
import { ACCEPT_TERMS } from "@/graphql/mutations";
import { CURRENT_TERMS_VERSION } from "@/lib/constants/terms";
import { triggerTermsGate } from "@/lib/terms-gate";
import { getToken, setToken } from "@/lib/auth";

const mockPush = jest.fn();
jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
  usePathname: () => "/",
}));

const accepted = {
  request: { query: ACCEPT_TERMS, variables: { termsVersion: CURRENT_TERMS_VERSION } },
  result: {
    data: {
      acceptTerms: { __typename: "TermsStatus", currentVersion: CURRENT_TERMS_VERSION, accepted: true },
    },
  },
};

const open = () => act(() => triggerTermsGate());

describe("TermsReacceptanceDialog (#723)", () => {
  beforeEach(() => mockPush.mockClear());

  it("stays closed until the server asks for acceptance", () => {
    render(<TermsReacceptanceDialog />, { mocks: [] });
    expect(screen.queryByTestId("terms-reacceptance-dialog")).not.toBeInTheDocument();
  });

  it("shows the Terms link, Accept and Sign out, with no way to dismiss it", () => {
    render(<TermsReacceptanceDialog />, { mocks: [] });
    open();

    expect(
      screen.getByRole("heading", { name: "We’ve updated our Terms of Service" })
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Read the Terms of Service/ })).toHaveAttribute(
      "href",
      "/terms"
    );
    expect(screen.getByRole("button", { name: "Accept and continue" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sign out" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /close/i })).not.toBeInTheDocument();

    fireEvent.keyDown(screen.getByTestId("terms-reacceptance-dialog"), { key: "Escape" });
    expect(screen.getByTestId("terms-reacceptance-dialog")).toBeInTheDocument();
  });

  it("accepts the current version and closes", async () => {
    render(<TermsReacceptanceDialog />, { mocks: [accepted] });
    open();

    fireEvent.click(screen.getByRole("button", { name: "Accept and continue" }));

    await waitFor(() =>
      expect(screen.queryByTestId("terms-reacceptance-dialog")).not.toBeInTheDocument()
    );
  });

  it("explains when the acceptance could not be saved", async () => {
    render(<TermsReacceptanceDialog />, {
      mocks: [{ request: accepted.request, error: new Error("Network down") }],
    });
    open();

    fireEvent.click(screen.getByRole("button", { name: "Accept and continue" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Network down");
    expect(screen.getByTestId("terms-reacceptance-dialog")).toBeInTheDocument();
  });

  it("signs out and goes to the sign-in page", () => {
    setToken("member-token");
    render(<TermsReacceptanceDialog />, { mocks: [] });
    open();

    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));

    expect(getToken()).toBeNull();
    expect(mockPush).toHaveBeenCalledWith("/auths/login");
  });
});

describe("TermsReacceptanceDialog focus (#723)", () => {
  it("starts on Accept and continue", async () => {
    render(<TermsReacceptanceDialog />, { mocks: [] });
    open();
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Accept and continue" })).toHaveFocus()
    );
  });
});
