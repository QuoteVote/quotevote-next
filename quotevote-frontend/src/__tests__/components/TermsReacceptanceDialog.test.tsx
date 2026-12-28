/**
 * The Terms re-acceptance prompt (#723).
 */
import { act, fireEvent, render, screen, waitFor } from "@/__tests__/utils/test-utils";
import { TermsReacceptanceDialog } from "@/components/TermsReacceptanceDialog";
import { ACCEPT_TERMS } from "@/graphql/mutations";
import { GET_TERMS_STATUS } from "@/graphql/queries";
import { CURRENT_TERMS_VERSION } from "@/lib/constants/terms";
import { triggerTermsGate } from "@/lib/terms-gate";
import { getToken, setToken } from "@/lib/auth";
import { useAppStore } from "@/store/useAppStore";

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

describe("TermsReacceptanceDialog notice at sign-in", () => {
  const memberId = "507f1f77bcf86cd799439011";
  const statusMock = (fields: { accepted: boolean; noticePending: boolean }) => ({
    request: { query: GET_TERMS_STATUS },
    result: {
      data: {
        termsStatus: {
          __typename: "TermsStatus",
          currentVersion: CURRENT_TERMS_VERSION,
          requiredVersion: CURRENT_TERMS_VERSION,
          effectiveFrom: "2027-01-24T12:00:00.000Z",
          ...fields,
        },
      },
    },
  });

  beforeEach(() => {
    jest.clearAllMocks();
    useAppStore.getState().setUserData({ _id: memberId, username: "member" });
  });
  afterEach(() => useAppStore.getState().logout());

  it("shows the notice with both links and the date to members who haven't accepted", async () => {
    render(<TermsReacceptanceDialog />, {
      mocks: [statusMock({ accepted: true, noticePending: true })],
    });

    expect(
      await screen.findByRole("heading", { name: "We’ve updated our Terms and Privacy Notice" })
    ).toBeInTheDocument();
    expect(screen.getByTestId("terms-notice-dialog")).toHaveTextContent("January 24, 2027");
    expect(screen.getByRole("link", { name: /Read the Terms of Service/ })).toHaveAttribute(
      "href",
      "/terms"
    );
    expect(screen.getByRole("link", { name: /Read the Privacy Notice/ })).toHaveAttribute(
      "href",
      "/privacy"
    );
    expect(screen.getByRole("button", { name: "Accept" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Not now" })).toBeInTheDocument();
  });

  it("closes on Not now and stays closed for the session", async () => {
    const key = `qv-terms-notice-dismissed:${memberId}:${CURRENT_TERMS_VERSION}`;
    const { unmount } = render(<TermsReacceptanceDialog />, {
      mocks: [statusMock({ accepted: true, noticePending: true })],
    });

    fireEvent.click(await screen.findByRole("button", { name: "Not now" }));
    expect(screen.queryByTestId("terms-notice-dialog")).not.toBeInTheDocument();
    expect(window.sessionStorage.setItem).toHaveBeenCalledWith(key, "1");
    unmount();

    (window.sessionStorage.getItem as jest.Mock).mockImplementation((k: string) =>
      k === key ? "1" : null
    );
    try {
      render(<TermsReacceptanceDialog />, {
        mocks: [statusMock({ accepted: true, noticePending: true })],
      });
      await act(async () => {
        await new Promise((r) => setTimeout(r, 0));
      });
      expect(screen.queryByTestId("terms-notice-dialog")).not.toBeInTheDocument();
    } finally {
      (window.sessionStorage.getItem as jest.Mock).mockReset();
    }
  });

  it("closes on Escape like Not now", async () => {
    render(<TermsReacceptanceDialog />, {
      mocks: [statusMock({ accepted: true, noticePending: true })],
    });

    fireEvent.keyDown(await screen.findByTestId("terms-notice-dialog"), { key: "Escape" });
    await waitFor(() =>
      expect(screen.queryByTestId("terms-notice-dialog")).not.toBeInTheDocument()
    );
  });

  it("records the acceptance and closes", async () => {
    render(<TermsReacceptanceDialog />, {
      mocks: [statusMock({ accepted: true, noticePending: true }), accepted],
    });

    fireEvent.click(await screen.findByRole("button", { name: "Accept" }));
    await waitFor(() =>
      expect(screen.queryByTestId("terms-notice-dialog")).not.toBeInTheDocument()
    );
  });

  it("shows nothing to members who already accepted", async () => {
    render(<TermsReacceptanceDialog />, {
      mocks: [statusMock({ accepted: true, noticePending: false })],
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("asks for acceptance without Not now once the Terms are in force", async () => {
    render(<TermsReacceptanceDialog />, {
      mocks: [statusMock({ accepted: false, noticePending: true })],
    });

    expect(await screen.findByTestId("terms-reacceptance-dialog")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sign out" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Not now" })).not.toBeInTheDocument();
  });
});
