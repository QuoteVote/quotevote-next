/**
 * MessageSend Component Tests
 * 
 * Tests for the MessageSend component including:
 * - Message input handling
 * - Send actions and mutations
 * - Blocking states and validation
 * - Typing indicator integration
 * - Error handling
 */

import { render, screen, fireEvent, waitFor } from '@/__tests__/utils/test-utils'
import MessageSend from '@/components/Chat/MessageSend'
import { useAppStore } from '@/store'
import { GET_USER_BLOCK_STATUS } from '@/graphql/queries'
import { toast } from 'sonner'

jest.mock('sonner', () => ({
  toast: Object.assign(jest.fn(), {
    success: jest.fn(),
    error: jest.fn(),
    info: jest.fn(),
  }),
}))

// Mock useQuery and useMutation from Apollo Client
const mockUseQuery = jest.fn()
const mockRefetchBlockStatus = jest.fn().mockResolvedValue({})
const mockMutate = jest.fn()
let mutationCallbacks: { onCompleted?: (data: unknown) => void; onError?: (error: Error) => void } = {}
const mockUseMutation = jest.fn((_mutation, options) => {
  // Store callbacks for later use
  mutationCallbacks = {
    onCompleted: options?.onCompleted,
    onError: options?.onError,
  }
  
  // Make mutate function call callbacks when invoked
  const mutateFn = async (mutateOptions?: { variables?: unknown }) => {
    try {
      const result = await mockMutate(mutateOptions)
      // Call onCompleted asynchronously to simulate Apollo behavior
      if (mutationCallbacks.onCompleted && result?.data) {
        // Use setTimeout to call in next tick
        setTimeout(() => {
          mutationCallbacks.onCompleted?.(result.data)
        }, 0)
      }
      return result
    } catch (error) {
      // Call onError asynchronously to simulate Apollo behavior
      if (mutationCallbacks.onError && error instanceof Error) {
        // Use setTimeout to call in next tick
        setTimeout(() => {
          mutationCallbacks.onError?.(error)
        }, 0)
      }
      throw error
    }
  }
  
  return [mutateFn, { loading: false, error: null }]
})
jest.mock('@apollo/client/react', () => ({
  ...jest.requireActual('@apollo/client/react'),
  useQuery: (query: unknown, options?: unknown) => mockUseQuery(query, options),
  useMutation: (mutation: unknown, options?: unknown) => mockUseMutation(mutation, options),
}))

// Mock Zustand store
jest.mock('@/store', () => ({
  useAppStore: jest.fn(),
}))

// Mock useGuestGuard
jest.mock('@/hooks/useGuestGuard', () => ({
  __esModule: true,
  default: jest.fn(() => () => true),
}))

// Mock useTypingIndicator
const mockHandleTyping = jest.fn()
const mockStopTyping = jest.fn()
jest.mock('@/hooks/useTypingIndicator', () => ({
  useTypingIndicator: jest.fn(() => ({
    handleTyping: mockHandleTyping,
    stopTyping: mockStopTyping,
  })),
}))

const mockUseAppStore = useAppStore as jest.MockedFunction<typeof useAppStore>

const mockCurrentUser = {
  _id: 'user1',
  name: 'Test User',
  username: 'testuser',
  avatar: 'https://example.com/avatar.jpg',
}


describe('MessageSend', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockHandleTyping.mockClear()
    mockStopTyping.mockClear()
    mockMutate.mockClear()
    mutationCallbacks = {}
    mockMutate.mockResolvedValue({ data: { createMessage: { _id: 'msg1', messageRoomId: 'room1' } } })

    // Mock useQuery to return an unblocked status by default
    mockUseQuery.mockImplementation((query) => {
      if (query === GET_USER_BLOCK_STATUS) {
        return {
          data: { userBlockStatus: { userId: 'user2', blockedByMe: false, blockedMe: false } },
          loading: false,
          error: undefined,
          refetch: mockRefetchBlockStatus,
        }
      }
      return { data: undefined, loading: false, error: undefined }
    })

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    mockUseAppStore.mockImplementation((selector: any) => {
      const state = {
        user: {
          data: mockCurrentUser,
        },
        chat: {
          selectedRoom: 'room1',
        },
        setSnackbar: jest.fn(),
        setChatSubmitting: jest.fn(),
      }
      return selector(state)
    })
  })

  it('renders message input and send button', () => {
    render(<MessageSend messageRoomId="room1" type="USER" />)

    expect(screen.getByPlaceholderText('Type a message...')).toBeInTheDocument()
    expect(screen.getByLabelText('Send message')).toBeInTheDocument()
  })

  it('updates input value when typing', () => {
    render(<MessageSend messageRoomId="room1" type="USER" />)

    const input = screen.getByPlaceholderText('Type a message...')
    fireEvent.change(input, { target: { value: 'Hello world' } })

    expect(input).toHaveValue('Hello world')
  })

  it('calls handleTyping when user types', () => {
    render(<MessageSend messageRoomId="room1" type="USER" />)

    const input = screen.getByPlaceholderText('Type a message...')
    fireEvent.change(input, { target: { value: 'H' } })

    expect(mockHandleTyping).toHaveBeenCalled()
  })

  it('sends message when send button is clicked', async () => {
    const setChatSubmitting = jest.fn()
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    mockUseAppStore.mockImplementation((selector: any) => {
      const state = {
        user: { data: mockCurrentUser },
        chat: {
          selectedRoom: 'room1',
        },
        setSnackbar: jest.fn(),
        setChatSubmitting,
      }
      return selector(state)
    })

    render(<MessageSend messageRoomId="room1" type="USER" />)

    const input = screen.getByPlaceholderText('Type a message...')
    const sendButton = screen.getByLabelText('Send message')

    fireEvent.change(input, { target: { value: 'Test message' } })
    fireEvent.click(sendButton)

    await waitFor(() => {
      expect(setChatSubmitting).toHaveBeenCalledWith(true)
    })

    await waitFor(() => {
      expect(setChatSubmitting).toHaveBeenCalledWith(false)
    })

    expect(mockStopTyping).toHaveBeenCalled()
    expect(input).toHaveValue('')
  })

  it('starts a direct room with the recipient, then selects it by its real id (#713)', async () => {
    const setSelectedChatRoom = jest.fn()
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    mockUseAppStore.mockImplementation((selector: any) =>
      selector({
        user: { data: mockCurrentUser },
        chat: { selectedRoom: null },
        setSnackbar: jest.fn(),
        setChatSubmitting: jest.fn(),
        setSelectedChatRoom,
      })
    )
    mockMutate.mockResolvedValue({
      data: { createMessage: { _id: 'msg1', messageRoomId: 'new-room' } },
    })

    render(<MessageSend messageRoomId={null} type="USER" componentId="user2" />)

    fireEvent.change(screen.getByPlaceholderText('Type a message...'), {
      target: { value: 'hello' },
    })
    fireEvent.click(screen.getByLabelText('Send message'))

    await waitFor(() => expect(mockMutate).toHaveBeenCalled())
    expect(mockMutate.mock.calls[0][0].variables.message).toMatchObject({
      type: 'USER',
      messageRoomId: null,
      componentId: 'user2',
      text: 'hello',
    })
    await waitFor(() => expect(setSelectedChatRoom).toHaveBeenCalledWith('new-room'))
  })

  it('sends message when Enter key is pressed', async () => {
    const setChatSubmitting = jest.fn()
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    mockUseAppStore.mockImplementation((selector: any) => {
      const state = {
        user: { data: mockCurrentUser },
        chat: {
          selectedRoom: 'room1',
        },
        setSnackbar: jest.fn(),
        setChatSubmitting,
      }
      return selector(state)
    })

    render(<MessageSend messageRoomId="room1" type="USER" />)

    const input = screen.getByPlaceholderText('Type a message...')
    fireEvent.change(input, { target: { value: 'Test message' } })
    fireEvent.keyDown(input, { key: 'Enter', shiftKey: false })

    await waitFor(() => {
      expect(setChatSubmitting).toHaveBeenCalled()
    })
  })

  it('does not send message when Shift+Enter is pressed', () => {
    const setChatSubmitting = jest.fn()
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    mockUseAppStore.mockImplementation((selector: any) => {
      const state = {
        user: { data: mockCurrentUser },
        chat: {
          selectedRoom: 'room1',
        },
        setSnackbar: jest.fn(),
        setChatSubmitting,
      }
      return selector(state)
    })

    render(<MessageSend messageRoomId="room1" type="USER" />)

    const input = screen.getByPlaceholderText('Type a message...')
    fireEvent.change(input, { target: { value: 'Test message' } })
    fireEvent.keyDown(input, { key: 'Enter', shiftKey: true })

    expect(setChatSubmitting).not.toHaveBeenCalled()
  })

  it('disables send button when input is empty', () => {
    render(<MessageSend messageRoomId="room1" type="USER" />)

    const sendButton = screen.getByLabelText('Send message')
    expect(sendButton).toBeDisabled()
  })

  it('disables input and shows blocked message when user is blocked', async () => {
    // Other user blocked the current user
    mockUseQuery.mockImplementation((query) =>
      query === GET_USER_BLOCK_STATUS
        ? {
            data: { userBlockStatus: { userId: 'user2', blockedByMe: false, blockedMe: true } },
            loading: false,
            error: undefined,
          }
        : { data: undefined, loading: false, error: undefined }
    )

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    mockUseAppStore.mockImplementation((selector: any) => {
      const state = {
        user: { data: mockCurrentUser },
        chat: {
          selectedRoom: 'room1',
        },
        setSnackbar: jest.fn(),
        setChatSubmitting: jest.fn(),
      }
      return selector(state)
    })

    render(<MessageSend messageRoomId="room1" type="USER" otherUserId="user2" />)

    await waitFor(() => {
      const input = screen.getByPlaceholderText('You have been blocked by this user')
      expect(input).toBeDisabled()
    })
  })

  it('queries block status for the other user and disables input when blocked by me', async () => {
    mockUseQuery.mockImplementation((query) =>
      query === GET_USER_BLOCK_STATUS
        ? {
            data: { userBlockStatus: { userId: 'user2', blockedByMe: true, blockedMe: false } },
            loading: false,
            error: undefined,
          }
        : { data: undefined, loading: false, error: undefined }
    )

    render(<MessageSend messageRoomId="room1" type="USER" otherUserId="user2" />)

    expect(mockUseQuery).toHaveBeenCalledWith(
      GET_USER_BLOCK_STATUS,
      expect.objectContaining({ variables: { userId: 'user2' }, skip: false })
    )
    await waitFor(() => {
      expect(screen.getByPlaceholderText('You have blocked this user')).toBeDisabled()
    })
  })

  it('handles mutation errors and shows snackbar', async () => {
    const setSnackbar = jest.fn()
    const setChatSubmitting = jest.fn()
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    mockUseAppStore.mockImplementation((selector: any) => {
      const state = {
        user: { data: mockCurrentUser },
        chat: {
          selectedRoom: 'room1',
        },
        setSnackbar,
        setChatSubmitting,
      }
      return selector(state)
    })

    // Suppress console.error for this test since the component logs errors
    const originalError = console.error
    console.error = jest.fn()

    try {
      // Mock mutation to throw error
      mockMutate.mockRejectedValueOnce(new Error('Failed to send message'))

      render(<MessageSend messageRoomId="room1" type="USER" />)

      const input = screen.getByPlaceholderText('Type a message...')
      const sendButton = screen.getByLabelText('Send message')

      fireEvent.change(input, { target: { value: 'Test message' } })
      fireEvent.click(sendButton)

      await waitFor(() => {
        expect(toast.error).toHaveBeenCalledWith(expect.any(String))
        expect(setChatSubmitting).toHaveBeenCalledWith(false)
      })
    } finally {
      console.error = originalError
    }
  })

  it('does not send empty messages', () => {
    const setChatSubmitting = jest.fn()
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    mockUseAppStore.mockImplementation((selector: any) => {
      const state = {
        user: { data: mockCurrentUser },
        chat: {
          selectedRoom: 'room1',
        },
        setSnackbar: jest.fn(),
        setChatSubmitting,
      }
      return selector(state)
    })

    render(<MessageSend messageRoomId="room1" type="USER" />)

    const input = screen.getByPlaceholderText('Type a message...')
    fireEvent.change(input, { target: { value: '   ' } })
    fireEvent.keyDown(input, { key: 'Enter', shiftKey: false })

    expect(setChatSubmitting).not.toHaveBeenCalled()
  })

  describe('message length (#797)', () => {
    it('caps the composer at 2,000 characters', () => {
      render(<MessageSend messageRoomId="room1" type="USER" />)

      expect(screen.getByPlaceholderText('Type a message...')).toHaveAttribute('maxLength', '2000')
    })

    it('shows the count only once a message gets close to the limit', () => {
      render(<MessageSend messageRoomId="room1" type="USER" />)
      const input = screen.getByPlaceholderText('Type a message...')

      fireEvent.change(input, { target: { value: 'x'.repeat(1799) } })
      expect(screen.queryByTestId('message-length-counter')).not.toBeInTheDocument()

      fireEvent.change(input, { target: { value: 'x'.repeat(1850) } })
      expect(screen.getByTestId('message-length-counter')).toHaveTextContent('1,850 / 2,000')
    })

    it('says the limit is reached at 2,000 characters', () => {
      render(<MessageSend messageRoomId="room1" type="USER" />)

      fireEvent.change(screen.getByPlaceholderText('Type a message...'), {
        target: { value: 'x'.repeat(2000) },
      })

      expect(screen.getByTestId('message-length-counter')).toHaveTextContent(
        '2,000 / 2,000 characters, the most a message can have'
      )
    })
  })
  // #850: the store only holds the open room's id, so the other member comes from MessageBox.
  describe('blocked direct chats (#850)', () => {
    const blockStatus = (blockedByMe: boolean, blockedMe: boolean) =>
      mockUseQuery.mockImplementation((query) =>
        query === GET_USER_BLOCK_STATUS
          ? {
              data: { userBlockStatus: { userId: 'user2', blockedByMe, blockedMe } },
              loading: false,
              error: undefined,
              refetch: mockRefetchBlockStatus,
            }
          : { data: undefined, loading: false, error: undefined }
      )

    it.each([
      ['blocked them', true, false, 'You have blocked this user'],
      ['was blocked', false, true, 'You have been blocked by this user'],
    ])('shows the right notice when the member %s, and nothing can be sent', (_, byMe, me, notice) => {
      blockStatus(byMe, me)
      render(<MessageSend messageRoomId="room1" type="USER" otherUserId="user2" />)

      expect(screen.getByPlaceholderText(notice)).toBeDisabled()
      expect(screen.getByLabelText('Send message')).toBeDisabled()
    })

    it('switches to the notice when a block lands, without reopening the chat, and back', () => {
      blockStatus(false, false)
      const { rerender } = render(
        <MessageSend messageRoomId="room1" type="USER" otherUserId="user2" />
      )
      expect(screen.getByPlaceholderText('Type a message...')).toBeEnabled()

      // Blocking from the chat menu refetches the block status that this box reads.
      blockStatus(true, false)
      rerender(<MessageSend messageRoomId="room1" type="USER" otherUserId="user2" />)
      expect(screen.getByPlaceholderText('You have blocked this user')).toBeDisabled()

      blockStatus(false, false)
      rerender(<MessageSend messageRoomId="room1" type="USER" otherUserId="user2" />)
      expect(screen.getByPlaceholderText('Type a message...')).toBeEnabled()
    })

    it('reads no block status in a discussion', () => {
      render(<MessageSend messageRoomId="room1" type="POST" otherUserId="user2" />)
      expect(mockUseQuery).toHaveBeenCalledWith(
        GET_USER_BLOCK_STATUS,
        expect.objectContaining({ skip: true })
      )
    })

    it('says a refused send once and reads the block status again', async () => {
      const originalError = console.error
      console.error = jest.fn()
      try {
        mockMutate.mockRejectedValueOnce(
          new Error('Cannot send message: a block exists between these users')
        )
        render(<MessageSend messageRoomId="room1" type="USER" otherUserId="user2" />)

        fireEvent.change(screen.getByPlaceholderText('Type a message...'), {
          target: { value: 'Hello' },
        })
        fireEvent.click(screen.getByLabelText('Send message'))

        await waitFor(() => expect(mockRefetchBlockStatus).toHaveBeenCalled())
        expect(toast).toHaveBeenCalledTimes(1)
        expect(toast).toHaveBeenCalledWith("You can't send messages in this chat.")
        expect(toast.error).not.toHaveBeenCalled()
      } finally {
        console.error = originalError
      }
    })

    it('keeps the app-wide error toast quiet for the send, since the box says it itself', () => {
      render(<MessageSend messageRoomId="room1" type="USER" otherUserId="user2" />)
      const sendOptions = mockUseMutation.mock.calls
        .map(([, options]) => options as { context?: { quietErrors?: boolean } } | undefined)
        .find((options) => options && 'onError' in options)
      expect(sendOptions?.context).toEqual({ quietErrors: true })
    })
  })

  describe('cached history after sending (#796)', () => {
    it('adds the sent message to the newest page and to the whole history', () => {
      render(<MessageSend messageRoomId="room1" type="USER" />)
      const sendOptions = mockUseMutation.mock.calls
        .map(([, options]) => options as { update?: (...args: unknown[]) => void } | undefined)
        .find((options) => options && 'update' in options)
      const existing = { messages: [{ _id: 'old', messageRoomId: 'room1' }] }
      const cache = {
        readQuery: jest.fn(() => existing),
        writeQuery: jest.fn(),
      }
      const createMessage = { _id: 'new', messageRoomId: 'room1' }

      sendOptions?.update?.(cache, { data: { createMessage } })

      const written = cache.writeQuery.mock.calls.map(
        ([arg]) => (arg as { variables: unknown }).variables
      )
      expect(written).toEqual([{ messageRoomId: 'room1', limit: 30 }, { messageRoomId: 'room1' }])
      expect(cache.writeQuery).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { messages: [...existing.messages, { readBy: [], ...createMessage }] },
        })
      )
    })

    it('skips a history that is not cached and never adds the same message twice', () => {
      render(<MessageSend messageRoomId="room1" type="USER" />)
      const sendOptions = mockUseMutation.mock.calls
        .map(([, options]) => options as { update?: (...args: unknown[]) => void } | undefined)
        .find((options) => options && 'update' in options)
      const cache = {
        readQuery: jest
          .fn()
          .mockReturnValueOnce(null)
          .mockReturnValueOnce({ messages: [{ _id: 'new', messageRoomId: 'room1' }] }),
        writeQuery: jest.fn(),
      }

      sendOptions?.update?.(cache, { data: { createMessage: { _id: 'new', messageRoomId: 'room1' } } })

      expect(cache.writeQuery).not.toHaveBeenCalled()
    })
  })
})
