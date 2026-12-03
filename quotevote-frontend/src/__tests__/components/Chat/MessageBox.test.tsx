/**
 * MessageBox Component Tests
 * 
 * Tests for the MessageBox component including:
 * - Room selection and display
 * - Header actions (back, block, remove buddy, close chat)
 * - Message rendering integration
 * - Loading and error states
 */

import { render, screen, fireEvent, waitFor } from '@/__tests__/utils/test-utils'
import MessageBox from '@/components/Chat/MessageBox'
import { useAppStore } from '@/store'
import { GET_CHAT_ROOMS, GET_BUDDY_LIST } from '@/graphql/queries'
import type { ChatRoom } from '@/types/chat'

// Mock Zustand store
jest.mock('@/store', () => ({
  useAppStore: jest.fn(),
}))

// Mock useGuestGuard
jest.mock('@/hooks/useGuestGuard', () => ({
  __esModule: true,
  default: jest.fn(() => () => true),
}))

// Mock useQuery from Apollo Client
const mockUseQuery = jest.fn()
jest.mock('@apollo/client/react', () => ({
  ...jest.requireActual('@apollo/client/react'),
  useQuery: (...args: unknown[]) => mockUseQuery(...args),
}))

// Mock useBuddyManagement
jest.mock('@/hooks/useBuddyManagement', () => ({
  useBuddyManagement: jest.fn(() => ({
    removeBuddy: jest.fn().mockResolvedValue({}),
  })),
}))

// Mock useUserBlock
const mockBlock = jest.fn().mockResolvedValue(undefined)
const mockUnblock = jest.fn().mockResolvedValue(undefined)
const mockUseUserBlock = jest.fn()
jest.mock('@/hooks/useUserBlock', () => ({
  useUserBlock: (...args: unknown[]) => mockUseUserBlock(...args),
}))

// Mock child components
jest.mock('@/components/Chat/MessageItemList', () => ({
  __esModule: true,
  default: ({ room }: { room: ChatRoom | null }) => (
    <div data-testid="message-item-list">
      {room ? `Messages for room: ${room._id}` : 'No room'}
    </div>
  ),
}))

jest.mock('@/components/Chat/MessageSend', () => ({
  __esModule: true,
  default: ({
    messageRoomId,
    componentId,
    otherUserId,
  }: {
    messageRoomId?: string | null
    componentId?: string | null
    otherUserId?: string | null
  }) => (
    <div
      data-testid="message-send"
      data-component-id={componentId ?? ''}
      data-other-user-id={otherUserId ?? ''}
    >
      Message send for room: {messageRoomId || 'none'}
    </div>
  ),
}))

jest.mock('@/components/Chat/TypingIndicator', () => ({
  __esModule: true,
  default: ({ messageRoomId }: { messageRoomId?: string | null }) => (
    <div data-testid="typing-indicator">
      Typing indicator for room: {messageRoomId || 'none'}
    </div>
  ),
}))

// Mock DropdownMenu components
jest.mock('@/components/ui/dropdown-menu', () => ({
  DropdownMenu: ({ children }: { children: React.ReactNode }) => <div data-testid="dropdown-menu">{children}</div>,
  DropdownMenuTrigger: ({ children, asChild }: { children: React.ReactNode; asChild?: boolean }) => 
    asChild ? <>{children}</> : <div data-testid="dropdown-trigger">{children}</div>,
  DropdownMenuContent: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="dropdown-content">{children}</div>
  ),
  DropdownMenuItem: ({ children, onClick }: { children: React.ReactNode; onClick?: () => void }) => (
    <div data-testid="dropdown-item" onClick={onClick}>{children}</div>
  ),
  DropdownMenuSeparator: () => <div data-testid="dropdown-separator" />,
}))

const mockUseAppStore = useAppStore as jest.MockedFunction<typeof useAppStore>

const mockRoom: ChatRoom = {
  _id: 'room1',
  title: 'Test Chat',
  messageType: 'USER',
  users: ['user1', 'user2'],
  created: new Date().toISOString(),
  avatar: 'https://example.com/avatar.jpg',
}

const mockCurrentUser = {
  _id: 'user1',
  name: 'Current User',
  username: 'currentuser',
}

// Mock query objects for reference (not used directly but kept for documentation)
// const mockChatRoomsQuery = {
//   request: {
//     query: GET_CHAT_ROOMS,
//   },
//   result: {
//     data: {
//       messageRooms: [mockRoom],
//     },
//   },
// }

describe('MessageBox', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockUseUserBlock.mockReturnValue({
      blockedByMe: false,
      blockedMe: false,
      block: mockBlock,
      unblock: mockUnblock,
      loading: false,
    })

    // Mock useQuery to return rooms and buddy list data by default
    mockUseQuery.mockImplementation((query) => {
      if (query === GET_CHAT_ROOMS) {
        return {
          data: { messageRooms: [mockRoom] },
          loading: false,
          error: undefined,
          refetch: jest.fn(),
        }
      }
      if (query === GET_BUDDY_LIST) {
        return {
          data: {
            getBuddyList: [{ user: { _id: 'user2', username: 'other-user' }, presence: null }],
          },
          loading: false,
          error: undefined,
        }
      }
      return { data: undefined, loading: false, error: undefined, refetch: jest.fn() }
    })
    
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    mockUseAppStore.mockImplementation((selector: any) => {
      const state = {
        user: {
          data: mockCurrentUser,
        },
        chat: {
          selectedRoom: 'room1',
          buddyList: [],
          presenceMap: {},
        },
        setSelectedChatRoom: jest.fn(),
        setChatOpen: jest.fn(),
        setSnackbar: jest.fn(),
      }
      return selector(state)
    })
  })

  it('renders "No room selected" when no room is provided', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    mockUseAppStore.mockImplementation((selector: any) => {
      const state = {
        user: { data: mockCurrentUser },
        chat: { selectedRoom: null, buddyList: [], presenceMap: {} },
        setSelectedChatRoom: jest.fn(),
        setChatOpen: jest.fn(),
        setSnackbar: jest.fn(),
      }
      return selector(state)
    })

    render(<MessageBox />)

    expect(screen.getByText('No room selected')).toBeInTheDocument()
  })

  it('renders the conversation header with title and presence subtitle, without an avatar', async () => {
    const { container } = render(<MessageBox />)

    await waitFor(() => {
      expect(screen.getByText('Test Chat')).toBeInTheDocument()
    })

    const header = container.querySelector('header.qv-convo-head')
    expect(header).toBeInTheDocument()
    expect(header).toContainElement(screen.getByText('Test Chat'))
    // Not in the presence map yet, so the other person reads as offline
    expect(screen.getByText('Offline · @other-user')).toBeInTheDocument()
    expect(screen.queryByText('Direct Message')).not.toBeInTheDocument()
    expect(screen.queryByText('Discussion')).not.toBeInTheDocument()
    expect(header?.querySelector('img')).toBeNull()
  })

  it("shows the other person's live presence from the store", async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    mockUseAppStore.mockImplementation((selector: any) =>
      selector({
        user: { data: mockCurrentUser },
        chat: { selectedRoom: 'room1', buddyList: [], presenceMap: { user2: { status: 'dnd' } } },
        setSelectedChatRoom: jest.fn(),
        setChatOpen: jest.fn(),
      })
    )

    render(<MessageBox />)

    expect(await screen.findByText('Do Not Disturb · @other-user')).toBeInTheDocument()
  })

  it('links a DM to the buddy profile and closes chat on click', async () => {
    const setChatOpen = jest.fn()
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    mockUseAppStore.mockImplementation((selector: any) =>
      selector({
        user: { data: mockCurrentUser },
        chat: { selectedRoom: 'room1', buddyList: [], presenceMap: {} },
        setSelectedChatRoom: jest.fn(),
        setChatOpen,
      })
    )

    render(<MessageBox />)

    const profileLink = await screen.findByRole('link', { name: "View other-user's profile" })
    expect(profileLink).toHaveAttribute('href', '/profile/other-user')
    expect(profileLink).toHaveTextContent('View profile')

    fireEvent.click(profileLink)
    expect(setChatOpen).toHaveBeenCalledWith(false)
  })

  it('has no profile link for a DM when the username is unknown', async () => {
    mockUseQuery.mockImplementation((query) =>
      query === GET_BUDDY_LIST
        ? { data: { getBuddyList: [] }, loading: false }
        : { data: { messageRooms: [mockRoom] }, loading: false, refetch: jest.fn() }
    )

    render(<MessageBox />)

    expect(await screen.findByText('Offline')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /View .* profile/ })).not.toBeInTheDocument()
  })

  it('links to the profile for a staged room username', async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    mockUseAppStore.mockImplementation((selector: any) => {
      const state = {
        user: { data: mockCurrentUser },
        chat: {
          selectedRoom: {
            _id: null,
            title: 'Staged DM',
            avatar: null,
            messageType: 'USER',
            users: ['user1', 'user3'],
            recipientId: 'user3',
            username: 'staged user',
          },
          buddyList: [],
          presenceMap: {},
        },
        setSelectedChatRoom: jest.fn(),
        setChatOpen: jest.fn(),
        setSnackbar: jest.fn(),
      }
      return selector(state)
    })

    render(<MessageBox />)

    const profileLink = await screen.findByRole('link', { name: "View staged user's profile" })
    expect(profileLink).toHaveAttribute('href', '/profile/staged%20user')
  })

  it('shows a discussion subtitle and no profile link for non-user rooms', async () => {
    const groupRoom: ChatRoom = {
      _id: 'group-room-1',
      title: 'Group Chat',
      messageType: 'POST',
      users: ['user1', 'user2', 'user3'],
      created: new Date().toISOString(),
    }

    render(<MessageBox roomOverride={groupRoom} />)

    await waitFor(() => {
      expect(screen.getByText('Group Chat')).toBeInTheDocument()
    })

    expect(screen.getByText('3 people · discussion')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /View .* profile/ })).not.toBeInTheDocument()
  })

  it('renders back button and calls setSelectedChatRoom when clicked', async () => {
    const setSelectedChatRoom = jest.fn()
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    mockUseAppStore.mockImplementation((selector: any) => {
      const state = {
        user: { data: mockCurrentUser },
        chat: { selectedRoom: 'room1', buddyList: [], presenceMap: {} },
        setSelectedChatRoom,
        setChatOpen: jest.fn(),
        setSnackbar: jest.fn(),
      }
      return selector(state)
    })

    render(<MessageBox />)

    await waitFor(() => {
      expect(screen.getByLabelText('Back to conversations')).toBeInTheDocument()
    })

    const backButton = screen.getByLabelText('Back to conversations')
    fireEvent.click(backButton)

    expect(setSelectedChatRoom).toHaveBeenCalledWith(null)
  })

  it('sends the first message of a staged room to the other member (#713)', async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    mockUseAppStore.mockImplementation((selector: any) =>
      selector({
        user: { data: mockCurrentUser },
        chat: {
          selectedRoom: {
            _id: null,
            title: 'Staged DM',
            avatar: null,
            messageType: 'USER',
            users: ['user1', 'user3'],
            recipientId: 'user3',
            username: 'staged user',
          },
          buddyList: [],
          presenceMap: {},
        },
        setSelectedChatRoom: jest.fn(),
        setChatOpen: jest.fn(),
        setSnackbar: jest.fn(),
      })
    )

    render(<MessageBox />)

    const send = await screen.findByTestId('message-send')
    expect(send).toHaveTextContent('Message send for room: none')
    expect(send).toHaveAttribute('data-component-id', 'user3')
  })

  it('sends no componentId in an existing room', async () => {
    render(<MessageBox />)

    const send = await screen.findByTestId('message-send')
    expect(send).not.toHaveTextContent('room: none')
    expect(send).toHaveAttribute('data-component-id', '')
  })

  it('gives the message box the other member of a direct chat, for the block notice (#850)', async () => {
    render(<MessageBox />)

    expect(await screen.findByTestId('message-send')).toHaveAttribute(
      'data-other-user-id',
      'user2'
    )
  })

  it('renders MessageItemList and MessageSend components when room is selected', async () => {
    render(<MessageBox />)

    await waitFor(() => {
      expect(screen.getByTestId('message-item-list')).toBeInTheDocument()
    })

    expect(screen.getByTestId('message-send')).toBeInTheDocument()
    expect(screen.getByTestId('typing-indicator')).toBeInTheDocument()
  })

  it('renders settings menu with block and remove buddy options for USER rooms', async () => {
    render(<MessageBox />)

    await waitFor(() => {
      expect(screen.getByLabelText('Chat settings')).toBeInTheDocument()
    })

    const settingsButton = screen.getByLabelText('Chat settings')
    fireEvent.click(settingsButton)

    await waitFor(() => {
      expect(screen.getByTestId('dropdown-content')).toBeInTheDocument()
      expect(screen.getByText('Block User')).toBeInTheDocument()
      expect(screen.getByText('Remove Buddy')).toBeInTheDocument()
      expect(screen.queryByText('Close Chat')).not.toBeInTheDocument()
    })
  })

  it('links a post discussion back to its post and closes chat on click', async () => {
    const setChatOpen = jest.fn()
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    mockUseAppStore.mockImplementation((selector: any) => {
      const state = {
        user: { data: mockCurrentUser },
        chat: { selectedRoom: 'room1', buddyList: [], presenceMap: {} },
        setSelectedChatRoom: jest.fn(),
        setChatOpen,
        setSnackbar: jest.fn(),
      }
      return selector(state)
    })
    const postRoom: ChatRoom = {
      _id: 'post-room-1',
      title: 'A post title',
      messageType: 'POST',
      users: ['user1', 'user2'],
      created: new Date().toISOString(),
      postDetails: { _id: 'post1', title: 'A post title', url: '/post/qa/a-post-title/post1' },
    }

    render(<MessageBox roomOverride={postRoom} />)

    const link = await screen.findByTestId('discussion-view-post')
    expect(link).toHaveAttribute('href', '/post/qa/a-post-title/post1')
    expect(link).toHaveAccessibleName('View post: A post title')
    expect(link).toHaveTextContent('View post')

    fireEvent.click(link)
    expect(setChatOpen).toHaveBeenCalledWith(false)
  })

  it('does not show a post link for direct messages or rooms without a valid post path', async () => {
    const { unmount } = render(<MessageBox />)
    await screen.findByRole('button', { name: /close chat/i })
    expect(screen.queryByTestId('discussion-view-post')).not.toBeInTheDocument()
    unmount()

    const offSiteRoom: ChatRoom = {
      _id: 'post-room-2',
      title: 'Off-site',
      messageType: 'POST',
      users: ['user1'],
      created: new Date().toISOString(),
      postDetails: { _id: 'post2', url: 'https://example.com/post/x/y/z' },
    }
    render(<MessageBox roomOverride={offSiteRoom} />)
    await screen.findByText('Off-site')
    expect(screen.queryByTestId('discussion-view-post')).not.toBeInTheDocument()
    expect(screen.getByText('1 person · discussion')).toBeInTheDocument()
  })

  it('calls block for the other user when not blocked', async () => {
    render(<MessageBox />)

    fireEvent.click(await screen.findByLabelText('Chat settings'))
    fireEvent.click(await screen.findByText('Block User'))

    await waitFor(() => expect(mockBlock).toHaveBeenCalledTimes(1))
    expect(mockUnblock).not.toHaveBeenCalled()
    expect(mockUseUserBlock).toHaveBeenCalledWith('user2')
  })

  it('shows Unblock User and calls unblock when blocked by me', async () => {
    mockUseUserBlock.mockReturnValue({
      blockedByMe: true,
      blockedMe: false,
      block: mockBlock,
      unblock: mockUnblock,
      loading: false,
    })
    render(<MessageBox />)

    fireEvent.click(await screen.findByLabelText('Chat settings'))
    fireEvent.click(await screen.findByText('Unblock User'))

    await waitFor(() => expect(mockUnblock).toHaveBeenCalledTimes(1))
    expect(mockBlock).not.toHaveBeenCalled()
  })

  it('renders close chat button and calls setChatOpen(false) when clicked', async () => {
    const setChatOpen = jest.fn()
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    mockUseAppStore.mockImplementation((selector: any) => {
      const state = {
        user: { data: mockCurrentUser },
        chat: { selectedRoom: 'room1', buddyList: [], presenceMap: {} },
        setSelectedChatRoom: jest.fn(),
        setChatOpen,
        setSnackbar: jest.fn(),
      }
      return selector(state)
    })

    render(<MessageBox />)

    const closeButton = await screen.findByRole('button', { name: /close chat/i })
    fireEvent.click(closeButton)

    expect(setChatOpen).toHaveBeenCalledWith(false)
  })

  it('hides settings menu for POST rooms and does not render Close Chat', async () => {
    const groupRoom: ChatRoom = {
      _id: 'group-room-1',
      title: 'Group Chat',
      messageType: 'POST',
      users: ['user1', 'user2', 'user3'],
      created: new Date().toISOString(),
    }

    render(<MessageBox roomOverride={groupRoom} />)

    await waitFor(() => {
      expect(screen.getByText('Group Chat')).toBeInTheDocument()
    })

    expect(screen.queryByLabelText('Chat settings')).not.toBeInTheDocument()
    expect(screen.queryByText('Close Chat')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /close chat/i })).toBeInTheDocument()
  })

  it('accepts roomOverride prop to override selected room', async () => {
    const overrideRoom: ChatRoom = {
      _id: 'room2',
      title: 'Override Room',
      messageType: 'USER',
      users: ['user1', 'user3'],
      created: new Date().toISOString(),
    }

    render(<MessageBox roomOverride={overrideRoom} />)

    await waitFor(() => {
      expect(screen.getByText('Override Room')).toBeInTheDocument()
    })
  })

  it('handles loading state while fetching rooms', () => {
    mockUseQuery.mockReturnValue({
      data: undefined,
      loading: true,
      error: undefined,
      refetch: jest.fn(),
    })

    render(<MessageBox />)

    // Should show no room selected while loading
    expect(screen.getByText('No room selected')).toBeInTheDocument()
  })
})
