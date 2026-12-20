import { render, screen, fireEvent, waitFor, within } from '@/__tests__/utils/test-utils'
import { resetStore } from '@/__tests__/utils/test-utils'
import { useAppStore } from '@/store/useAppStore'
import { UPDATE_USER } from '@/graphql/mutations'
import { GET_USER } from '@/graphql/queries'

// Mock next/navigation
const mockPush = jest.fn()
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush, replace: jest.fn(), back: jest.fn() }),
  usePathname: () => '/settings',
  useSearchParams: () => new URLSearchParams(),
}))

// Mock ThemeContext
const mockToggleTheme = jest.fn().mockReturnValue('light')
const mockSetTheme = jest.fn()
const mockToggleNeoBrutalism = jest.fn().mockReturnValue(false)
jest.mock('@/context/ThemeContext', () => ({
  useTheme: () => ({
    themeMode: 'light',
    setTheme: mockSetTheme,
    toggleTheme: mockToggleTheme,
    isDarkMode: false,
    neoBrutalism: false,
    toggleNeoBrutalism: mockToggleNeoBrutalism,
    theme: { mode: 'light', palette: { background: '#ffffff', text: '#111827' } },
  }),
}))

let SettingsPageClient: React.ComponentType
beforeAll(async () => {
  const mod = await import('@/app/(dashboard)/settings/SettingsPageClient')
  SettingsPageClient = mod.default
})

const mockUser = {
  id: 'user-1',
  _id: 'user-1',
  username: 'testuser',
  name: 'Test User',
  email: 'test@example.com',
  avatar: 'https://example.com/avatar.png',
  admin: false,
  accountStatus: 'active',
}

const getUserMock = {
  request: {
    query: GET_USER,
    variables: { username: 'testuser' },
  },
  result: {
    data: {
      user: {
        _id: 'user-1',
        name: 'Test User',
        username: 'testuser',
        upvotes: 0,
        downvotes: 0,
        _followingId: [],
        _followersId: [],
        avatar: 'https://example.com/avatar.png',
        contributorBadge: false,
        reputation: null,
      },
    },
  },
}

const saveEmailMock = {
  request: {
    query: UPDATE_USER,
    variables: {
      user: {
        _id: 'user-1',
        themePreference: 'light',
        email: 'new@example.com',
        currentPassword: 'Old-password-1',
      },
    },
  },
  result: {
    data: {
      updateUser: {
        _id: 'user-1',
        username: 'testuser',
        email: 'new@example.com',
        name: 'Test User',
        avatar: 'https://example.com/avatar.png',
        admin: false,
        accountStatus: 'active',
        themePreference: 'light',
        contributorBadge: false,
      },
    },
  },
}

describe('Settings Page (#536: account and app preferences only)', () => {
  beforeEach(() => {
    resetStore()
    mockPush.mockClear()
    mockSetTheme.mockClear()
    mockToggleNeoBrutalism.mockClear()
    useAppStore.getState().setUserData(mockUser)
  })

  it('is called Settings, not Settings & Privacy', () => {
    render(<SettingsPageClient />, { mocks: [getUserMock] })
    expect(screen.getByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument()
    expect(screen.queryByText(/privacy/i)).not.toBeInTheDocument()
  })

  it('has no profile editing: no photo, name, username, About or banner', () => {
    render(<SettingsPageClient />, { mocks: [getUserMock] })
    expect(screen.queryByText(/change photo/i)).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/display name/i)).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/^username$/i)).not.toBeInTheDocument()
    expect(screen.queryByLabelText('About')).not.toBeInTheDocument()
    expect(screen.queryByText(/profile background/i)).not.toBeInTheDocument()
  })

  it('points to Edit profile for those instead', () => {
    render(<SettingsPageClient />, { mocks: [getUserMock] })
    expect(screen.getByTestId('settings-edit-profile-link')).toHaveAttribute(
      'href',
      '/profile/testuser/edit'
    )
  })

  it('has the settings menu, ending in Sign out', () => {
    render(<SettingsPageClient />, { mocks: [getUserMock] })
    const menu = screen.getByRole('complementary', { name: 'Settings menu' })
    const nav = within(menu).getByRole('navigation', { name: 'Settings sections' })
    expect(within(nav).getByRole('link', { name: /^Account/ })).toHaveAttribute('aria-current', 'location')
    expect(within(nav).getByRole('link', { name: /^Appearance/ })).toHaveAttribute('href', '#appearance')
    expect(within(nav).getByRole('link', { name: /^Edit profile/ })).toHaveAttribute('href', '/profile/testuser/edit')
    expect(within(nav).getByRole('link', { name: /^Avatar/ })).toHaveAttribute('href', '/profile/testuser/avatar')
    // A link to the sign-out page, not a button that saves or submits anything here.
    expect(within(menu).getByRole('link', { name: 'Sign out' })).toHaveAttribute('href', '/logout')
    expect(screen.queryByRole('button', { name: /sign out/i })).not.toBeInTheDocument()
  })

  it('marks the section you jump to', () => {
    render(<SettingsPageClient />, { mocks: [getUserMock] })
    const nav = screen.getByRole('navigation', { name: 'Settings sections' })
    fireEvent.click(within(nav).getByRole('link', { name: /^Appearance/ }))
    expect(within(nav).getByRole('link', { name: /^Appearance/ })).toHaveAttribute('aria-current', 'location')
    expect(within(nav).getByRole('link', { name: /^Account/ })).not.toHaveAttribute('aria-current')
  })

  it('shows the account email and the theme and style choices', () => {
    render(<SettingsPageClient />, { mocks: [getUserMock] })
    expect(screen.getByLabelText('Email')).toHaveValue('test@example.com')
    const theme = screen.getByRole('radiogroup', { name: 'Theme' })
    expect(within(theme).getByRole('radio', { name: 'Light' })).toBeChecked()
    expect(within(theme).getByRole('radio', { name: 'Dark' })).not.toBeChecked()
    const style = screen.getByRole('radiogroup', { name: 'Style' })
    expect(within(style).getByRole('radio', { name: 'Standard' })).toBeChecked()
    expect(within(style).getByRole('radio', { name: 'Neo-Brutalism' })).not.toBeChecked()
  })

  it('switches the style right away without needing Save', () => {
    render(<SettingsPageClient />, { mocks: [getUserMock] })
    fireEvent.click(screen.getByRole('radio', { name: 'Neo-Brutalism' }))
    expect(mockToggleNeoBrutalism).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: /save changes/i })).toBeDisabled()
  })

  it('keeps Save disabled until something changes', async () => {
    render(<SettingsPageClient />, { mocks: [getUserMock] })
    expect(screen.getByRole('button', { name: /save changes/i })).toBeDisabled()
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'new@example.com' } })
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /save changes/i })).not.toBeDisabled()
    })
  })

  it('enables Save when only dark mode changes', async () => {
    render(<SettingsPageClient />, { mocks: [getUserMock] })
    fireEvent.click(screen.getByRole('radio', { name: 'Dark' }))
    expect(mockSetTheme).toHaveBeenCalledWith('dark')
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /save changes/i })).not.toBeDisabled()
    })
    expect(screen.getByRole('status')).toHaveTextContent('You have unsaved changes')
  })

  it('Discard puts back the email and the theme', async () => {
    render(<SettingsPageClient />, { mocks: [getUserMock] })
    expect(screen.getByRole('status')).toHaveTextContent('All changes saved')
    expect(screen.queryByRole('button', { name: 'Discard' })).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'new@example.com' } })
    fireEvent.click(screen.getByRole('radio', { name: 'Dark' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Discard' }))
    await waitFor(() => {
      expect(screen.getByLabelText('Email')).toHaveValue('test@example.com')
    })
    expect(mockSetTheme).toHaveBeenLastCalledWith('light')
    expect(screen.getByRole('button', { name: /save changes/i })).toBeDisabled()
  })

  it('shows an error for an invalid email and does not save', async () => {
    render(<SettingsPageClient />, { mocks: [getUserMock] })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'not-an-email' } })
    fireEvent.click(screen.getByRole('button', { name: /save changes/i }))
    expect(await screen.findByText('Please enter a valid email')).toBeInTheDocument()
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true')
  })

  it('keeps Change password under Account (#595 review)', () => {
    render(<SettingsPageClient />, { mocks: [getUserMock] })
    const account = screen.getByRole('region', { name: 'Account' })
    expect(account).toContainElement(screen.getByRole('button', { name: 'Change password' }))
  })

  it('changes the password on its own, without submitting the Settings form', async () => {
    const passwordMock = {
      request: {
        query: UPDATE_USER,
        variables: {
          user: { _id: 'user-1', password: 'Brand-new-pass1', currentPassword: 'Old-password-1' },
        },
      },
      result: { data: { updateUser: saveEmailMock.result.data.updateUser } },
    }
    render(<SettingsPageClient />, { mocks: [getUserMock, passwordMock] })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'new@example.com' } })
    fireEvent.click(screen.getByRole('button', { name: 'Change password' }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText('Current password'), {
      target: { value: 'Old-password-1' },
    })
    fireEvent.change(within(dialog).getByLabelText('New password'), {
      target: { value: 'Brand-new-pass1' },
    })
    fireEvent.change(within(dialog).getByLabelText('Confirm new password'), {
      target: { value: 'Brand-new-pass1' },
    })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Change password' }))

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
    // Only the password mock exists, so a Settings save here would have failed the mutation;
    // the unsaved email edit is still pending.
    expect(screen.getByLabelText('Email')).toHaveValue('new@example.com')
    expect(useAppStore.getState().user.data?.email).toBe('test@example.com')
  })

  it('asks for the current password only once the email changes (#748)', () => {
    render(<SettingsPageClient />, { mocks: [getUserMock] })
    expect(screen.queryByLabelText('Current password')).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'new@example.com' } })
    expect(screen.getByLabelText('Current password')).toHaveAttribute(
      'autocomplete',
      'current-password'
    )
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'Test@Example.com' } })
    expect(screen.queryByLabelText('Current password')).not.toBeInTheDocument()
  })

  it('does not save a new email without the current password (#748)', async () => {
    render(<SettingsPageClient />, { mocks: [getUserMock] })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'new@example.com' } })
    fireEvent.click(screen.getByRole('button', { name: /save changes/i }))
    expect(
      await screen.findByText('Enter your current password to change your email')
    ).toBeInTheDocument()
    expect(screen.getByLabelText('Current password')).toHaveAttribute('aria-invalid', 'true')
    expect(useAppStore.getState().user.data?.email).toBe('test@example.com')
  })

  it('shows a wrong current password on that field (#748)', async () => {
    const wrongPasswordMock = {
      request: saveEmailMock.request,
      result: { errors: [{ message: 'Current password is incorrect' }] },
    }
    render(<SettingsPageClient />, { mocks: [getUserMock, wrongPasswordMock] })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'new@example.com' } })
    fireEvent.change(screen.getByLabelText('Current password'), {
      target: { value: 'Old-password-1' },
    })
    fireEvent.click(screen.getByRole('button', { name: /save changes/i }))
    expect(await screen.findByText('Current password is incorrect')).toBeInTheDocument()
    expect(screen.getByLabelText('Current password')).toHaveAttribute('aria-invalid', 'true')
    expect(useAppStore.getState().user.data?.email).toBe('test@example.com')
  })

  it('saves only the account fields', async () => {
    render(<SettingsPageClient />, { mocks: [getUserMock, saveEmailMock, getUserMock] })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'new@example.com' } })
    fireEvent.change(screen.getByLabelText('Current password'), {
      target: { value: 'Old-password-1' },
    })
    fireEvent.click(screen.getByRole('button', { name: /save changes/i }))
    await waitFor(() => {
      expect(useAppStore.getState().user.data?.email).toBe('new@example.com')
    })
    expect(useAppStore.getState().user.data?.name).toBe('Test User')
  })
})
