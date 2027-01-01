import { fireEvent, render, screen, waitFor } from '@/__tests__/utils/test-utils';
import StatusEditor from '@/components/Chat/StatusEditor';
import { useAppStore } from '@/store';

const mockSave = jest.fn().mockResolvedValue({});
jest.mock('@apollo/client/react', () => ({
  ...jest.requireActual('@apollo/client/react'),
  useMutation: () => [mockSave, { loading: false }],
}));

it('starts private, enables messages for Available and enforces the limit on save', async () => {
  useAppStore.getState().resetStore();
  render(<StatusEditor open onClose={jest.fn()} />);
  const select = screen.getByRole('combobox');
  const field = screen.getByLabelText('Status Message');
  expect(select).toHaveValue('invisible');
  expect(field).toBeDisabled();
  expect(screen.getByRole('option', { name: /Available/ })).toBeInTheDocument();
  fireEvent.change(select, { target: { value: 'online' } });
  expect(field).toBeEnabled();
  fireEvent.change(field, { target: { value: 'x'.repeat(161) } });
  expect(field).toHaveValue('x'.repeat(160));
  expect(screen.getByText('160/160 characters')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(mockSave).toHaveBeenCalledWith({
    variables: { presence: { status: 'online', statusMessage: 'x'.repeat(160) } },
  }));
});
