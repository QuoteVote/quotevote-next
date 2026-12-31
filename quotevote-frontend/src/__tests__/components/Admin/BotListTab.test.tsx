import { render, screen, waitFor } from '@/__tests__/utils/test-utils'
import { resetStore } from '@/__tests__/utils/test-utils'
import BotListTab from '@/components/Admin/BotListTab'
import { GET_BOT_REPORTED_USERS } from '@/graphql/queries'

// Mock responsive hook
jest.mock('@/hooks/useResponsive', () => ({
  useResponsive: () => ({ isSmallScreen: false }),
}))

// Mock next/navigation
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn() }),
  usePathname: () => '/control-panel',
}))

const botReportsMock = {
  request: {
    query: GET_BOT_REPORTED_USERS,
    variables: { sortBy: 'botReports', limit: 100 },
  },
  result: {
    data: {
      getBotReportedUsers: [
        {
          _id: 'bot-1',
          name: 'Bot User',
          username: 'botuser',
          email: 'bot@example.com',
          botReports: 7,
          accountStatus: 'active',
          lastBotReportDate: '2026-03-01',
          joined: '2025-01-01',
          avatar: null,
          contributorBadge: false,
        },
        {
          _id: 'bot-2',
          name: 'Disabled Bot',
          username: 'disabledbot',
          email: 'disabled@example.com',
          botReports: 3,
          accountStatus: 'disabled',
          lastBotReportDate: '2026-02-15',
          joined: '2025-06-01',
          avatar: null,
          contributorBadge: false,
        },
      ],
    },
  },
}

const emptyBotReportsMock = {
  request: {
    query: GET_BOT_REPORTED_USERS,
    variables: { sortBy: 'botReports', limit: 100 },
  },
  result: {
    data: {
      getBotReportedUsers: [],
    },
  },
}

describe('BotListTab', () => {
  beforeEach(() => {
    resetStore()
  })

  it('renders bot reports with user data', async () => {
    render(<BotListTab />, { mocks: [botReportsMock] })

    await waitFor(() => {
      // Both desktop table and mobile cards render each user, so use getAllByText
      expect(screen.getAllByText('botuser').length).toBeGreaterThan(0)
      expect(screen.getAllByText('bot@example.com').length).toBeGreaterThan(0)
    })
  })

  it('shows report count badges', async () => {
    render(<BotListTab />, { mocks: [botReportsMock] })

    await waitFor(() => {
      // Report counts appear in both desktop and mobile layouts
      expect(screen.getAllByText('7').length).toBeGreaterThan(0)
      expect(screen.getAllByText('3').length).toBeGreaterThan(0)
    })
  })

  it('shows disable button for active users', async () => {
    render(<BotListTab />, { mocks: [botReportsMock] })

    await waitFor(() => {
      const disableButtons = screen.getAllByText('Disable')
      expect(disableButtons.length).toBeGreaterThan(0)
    })
  })

  it('shows enable button for disabled users', async () => {
    render(<BotListTab />, { mocks: [botReportsMock] })

    await waitFor(() => {
      const enableButtons = screen.getAllByText('Enable')
      expect(enableButtons.length).toBeGreaterThan(0)
    })
  })

  it('shows deletion state without offering enable or disable actions', async () => {
    const deletingMock = {
      ...botReportsMock,
      result: {
        data: {
          getBotReportedUsers: [
            {
              ...botReportsMock.result.data.getBotReportedUsers[0],
              accountStatus: 'deletion_in_progress',
            },
          ],
        },
      },
    }
    render(<BotListTab />, { mocks: [deletingMock] })

    await waitFor(() => {
      expect(screen.getAllByText('Deleting').length).toBeGreaterThan(0)
      // The desktop table and the mobile cards both explain why there is no action
      // button, instead of leaving an em dash for a screen reader to read out.
      expect(screen.getAllByText('Account pending deletion')).toHaveLength(2)
    })
    expect(screen.queryByRole('button', { name: 'Disable' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Enable' })).not.toBeInTheDocument()
  })

  it('shows empty state when no reports', async () => {
    render(<BotListTab />, { mocks: [emptyBotReportsMock] })

    await waitFor(() => {
      expect(screen.getByText('No bot reports')).toBeInTheDocument()
    })
  })

  it('shows the last report date when the API sends it as milliseconds in a string', async () => {
    const msMock = {
      ...botReportsMock,
      result: {
        data: {
          getBotReportedUsers: [
            { ...botReportsMock.result.data.getBotReportedUsers[0], lastBotReportDate: '1769947200000' },
          ],
        },
      },
    }
    render(<BotListTab />, { mocks: [msMock] })

    await waitFor(() => {
      expect(screen.getAllByText('Feb 1, 2026').length).toBeGreaterThan(0)
    })
    expect(screen.queryByText(/Invalid date/)).not.toBeInTheDocument()
  })

  it('shows sort selector', async () => {
    render(<BotListTab />, { mocks: [botReportsMock] })

    await waitFor(() => {
      // Sort select trigger renders the current sort option label
      expect(screen.getByText('Most Reports')).toBeInTheDocument()
    })
  })
})
