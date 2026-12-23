import { render, screen, within } from '@testing-library/react'
import SettingsShell from '@/components/settings/SettingsShell'
import { useAppStore } from '@/store/useAppStore'

jest.mock('@/components/DisplayAvatar', () => ({
  DisplayAvatar: () => <span data-testid="avatar" />,
}))

describe('SettingsShell', () => {
  beforeEach(() => {
    useAppStore.getState().setUserData({ _id: 'u1', username: 'carla', name: 'Carla Doe' })
  })

  it('keeps the menu beside Edit profile and marks it as the current page', () => {
    render(
      <SettingsShell active="edit-profile">
        <h1>Edit profile</h1>
      </SettingsShell>
    )
    const nav = screen.getByRole('navigation', { name: 'Settings sections' })
    expect(within(nav).getByRole('link', { name: /^Edit profile/ })).toHaveAttribute('aria-current', 'page')
    // From another page, Account and Appearance go back to the settings page.
    expect(within(nav).getByRole('link', { name: /^Account/ })).toHaveAttribute('href', '/settings#account')
    expect(within(nav).getByRole('link', { name: /^Appearance/ })).toHaveAttribute('href', '/settings#appearance')
    expect(screen.getByTestId('settings-menu-profile')).toHaveAttribute('href', '/profile/carla')
    expect(screen.getByRole('heading', { name: 'Edit profile' })).toBeInTheDocument()
  })

  it('hides the menu on phones for the avatar editor, which has its own header', () => {
    render(
      <SettingsShell active="avatar" hideMenuOnPhone>
        <p>editor</p>
      </SettingsShell>
    )
    const menu = screen.getByRole('complementary', { name: 'Settings menu' })
    expect(menu).toHaveClass('max-lg:hidden')
    expect(within(menu).getByRole('link', { name: /^Avatar/ })).toHaveAttribute('aria-current', 'page')
  })
})
