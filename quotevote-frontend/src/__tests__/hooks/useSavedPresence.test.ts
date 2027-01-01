import { renderHook, waitFor } from '@testing-library/react';
import { useSavedPresence } from '@/hooks/useSavedPresence';
import { useAppStore } from '@/store';

const mockQuery = jest.fn();
jest.mock('@/lib/apollo', () => ({ getApolloClient: () => ({ query: mockQuery }) }));

beforeEach(() => {
  useAppStore.getState().resetStore();
  mockQuery.mockResolvedValue({
    data: { getPresence: { userId: 'member', status: 'away', statusMessage: 'Lunch' } },
  });
});

it('restores a saved choice after reload', async () => {
  renderHook(() => useSavedPresence('member', true));
  await waitFor(() => expect(useAppStore.getState().chat).toMatchObject({
    userStatus: 'away', userStatusMessage: 'Lunch',
  }));
});

it('loads a directly visited profile without changing the viewer', async () => {
  renderHook(() => useSavedPresence('member', false));
  await waitFor(() => expect(useAppStore.getState().chat.presenceMap.member).toMatchObject({
    status: 'away', statusMessage: 'Lunch',
  }));
  expect(useAppStore.getState().chat.userStatus).toBe('invisible');
});
