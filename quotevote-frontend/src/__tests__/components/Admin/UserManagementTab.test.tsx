import { render, screen, waitFor, fireEvent, within, resetStore } from '@/__tests__/utils/test-utils'
import UserManagementTab from '@/components/Admin/UserManagementTab'
import { GET_USERS } from '@/graphql/queries'
import { DISABLE_USER, ENABLE_USER } from '@/graphql/mutations'
import type { AdminUser } from '@/types/admin'

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn() }),
  usePathname: () => '/control-panel',
}))

const member = (overrides: Partial<AdminUser> = {}): AdminUser => ({
  _id: 'user-1',
  username: 'alice',
  name: 'Alice',
  email: 'alice@example.test',
  admin: false,
  accountStatus: 'active',
  contributorBadge: false,
  ...overrides,
})

const usersMock = (users: AdminUser[], search?: string) => ({
  request: {
    query: GET_USERS,
    variables: { limit: 100, offset: 0, ...(search ? { search } : {}) },
  },
  result: { data: { users } },
})

const alice = member()
const closedBob = member({ _id: 'user-2', username: 'bob', name: 'Bob', email: 'bob@example.test', accountStatus: 'disabled' })
const admin = member({ _id: 'user-3', username: 'root', name: 'Root', email: 'root@example.test', admin: true })

/** The desktop table; the phone cards repeat the same rows. */
const table = () => screen.getByRole('table')

describe('UserManagementTab', () => {
  beforeEach(() => {
    resetStore()
  })

  it('shows each user with their email and whether the account is active or closed', async () => {
    render(<UserManagementTab />, { mocks: [usersMock([alice, closedBob, admin])] })

    await waitFor(() => expect(within(table()).getByText('@alice')).toBeInTheDocument())
    expect(within(table()).getByText('alice@example.test')).toBeInTheDocument()
    const bobRow = within(table()).getByText('@bob').closest('tr') as HTMLElement
    expect(within(bobRow).getByText('Closed')).toBeInTheDocument()
    expect(within(bobRow).getByRole('button', { name: "Reopen @bob's account" })).toBeInTheDocument()
    const aliceRow = within(table()).getByText('@alice').closest('tr') as HTMLElement
    expect(within(aliceRow).getByRole('button', { name: "Close @alice's account" })).toBeInTheDocument()
  })

  it('offers no close action for an admin account', async () => {
    render(<UserManagementTab />, { mocks: [usersMock([admin])] })

    await waitFor(() => expect(within(table()).getByText('@root')).toBeInTheDocument())
    const row = within(table()).getByText('@root').closest('tr') as HTMLElement
    expect(within(row).queryByRole('button', { name: /close/i })).not.toBeInTheDocument()
    expect(within(row).getByText('Admin')).toBeInTheDocument()
  })

  it('searches by username, name or email', async () => {
    render(<UserManagementTab />, {
      mocks: [usersMock([alice, closedBob]), usersMock([closedBob], 'bob@')],
    })

    await waitFor(() => expect(within(table()).getByText('@alice')).toBeInTheDocument())
    fireEvent.change(screen.getByLabelText('Search users by username, name or email'), {
      target: { value: ' bob@ ' },
    })

    await waitFor(() => expect(within(table()).queryByText('@alice')).not.toBeInTheDocument())
    expect(within(table()).getByText('@bob')).toBeInTheDocument()
    expect(screen.getByText('Matching Users')).toBeInTheDocument()
  })

  it('says so when nothing matches', async () => {
    render(<UserManagementTab />, { mocks: [usersMock([alice]), usersMock([], 'nobody')] })

    await waitFor(() => expect(within(table()).getByText('@alice')).toBeInTheDocument())
    fireEvent.change(screen.getByLabelText('Search users by username, name or email'), {
      target: { value: 'nobody' },
    })

    expect(await screen.findByText('No users match this search')).toBeInTheDocument()
  })

  it('closes an account only after it is confirmed', async () => {
    const disableMock = {
      request: { query: DISABLE_USER, variables: { userId: 'user-1' } },
      result: jest.fn(() => ({ data: { disableUser: { _id: 'user-1', accountStatus: 'disabled' } } })),
    }
    render(<UserManagementTab />, {
      mocks: [
        usersMock([alice]),
        disableMock,
        usersMock([member({ accountStatus: 'disabled' })]),
      ],
    })

    await waitFor(() => expect(within(table()).getByText('@alice')).toBeInTheDocument())
    fireEvent.click(within(table()).getByRole('button', { name: "Close @alice's account" }))

    const dialog = await screen.findByRole('alertdialog')
    expect(within(dialog).getByText("Close @alice's account?")).toBeInTheDocument()
    expect(within(dialog).getByText(/posts, comments and messages stay/)).toBeInTheDocument()
    expect(disableMock.result).not.toHaveBeenCalled()

    fireEvent.click(within(dialog).getByRole('button', { name: 'Close account' }))

    await waitFor(() => expect(disableMock.result).toHaveBeenCalled())
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
  })

  it('changes nothing when the dialog is cancelled', async () => {
    const disableMock = {
      request: { query: DISABLE_USER, variables: { userId: 'user-1' } },
      result: jest.fn(() => ({ data: { disableUser: { _id: 'user-1', accountStatus: 'disabled' } } })),
    }
    render(<UserManagementTab />, { mocks: [usersMock([alice]), disableMock] })

    await waitFor(() => expect(within(table()).getByText('@alice')).toBeInTheDocument())
    fireEvent.click(within(table()).getByRole('button', { name: "Close @alice's account" }))
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Cancel' }))

    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
    expect(disableMock.result).not.toHaveBeenCalled()
  })

  it('reopens a closed account after it is confirmed', async () => {
    const enableMock = {
      request: { query: ENABLE_USER, variables: { userId: 'user-2' } },
      result: jest.fn(() => ({ data: { enableUser: { _id: 'user-2', accountStatus: 'active' } } })),
    }
    render(<UserManagementTab />, {
      mocks: [usersMock([closedBob]), enableMock, usersMock([member({ ...closedBob, accountStatus: 'active' })])],
    })

    await waitFor(() => expect(within(table()).getByText('@bob')).toBeInTheDocument())
    fireEvent.click(within(table()).getByRole('button', { name: "Reopen @bob's account" }))
    const dialog = await screen.findByRole('alertdialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Reopen account' }))

    await waitFor(() => expect(enableMock.result).toHaveBeenCalled())
  })

  it('keeps the dialog open and shows the reason when closing fails', async () => {
    const failingMock = {
      request: { query: DISABLE_USER, variables: { userId: 'user-1' } },
      result: { errors: [{ message: 'Cannot disable admin accounts' }] },
    }
    render(<UserManagementTab />, { mocks: [usersMock([alice]), failingMock] })

    await waitFor(() => expect(within(table()).getByText('@alice')).toBeInTheDocument())
    fireEvent.click(within(table()).getByRole('button', { name: "Close @alice's account" }))
    const dialog = await screen.findByRole('alertdialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close account' }))

    await waitFor(() => expect(within(dialog).getByRole('button', { name: 'Close account' })).not.toBeDisabled())
    expect(screen.getByRole('alertdialog')).toBeInTheDocument()
  })
})
