import { createdRange } from '~/data/utils/dateRange';

describe('createdRange (#882)', () => {
  it('covers the whole end day for a date-only end', () => {
    expect(createdRange('2026-09-12', '2026-09-12')).toEqual({
      gte: new Date('2026-09-12T00:00:00.000Z'),
      lt: new Date('2026-09-13T00:00:00.000Z'),
    });
  });

  it('includes a post late on the end day and leaves out the next day', () => {
    const { lt } = createdRange(undefined, '2026-09-12');
    expect(new Date('2026-09-12T23:05:16Z') < lt!).toBe(true);
    expect(new Date('2026-09-13T00:00:00Z') < lt!).toBe(false);
  });

  it('keeps lte for a full timestamp', () => {
    expect(createdRange('2024-01-01T00:00:00Z', '2024-01-31T12:30:00Z')).toEqual({
      gte: new Date('2024-01-01T00:00:00Z'),
      lte: new Date('2024-01-31T12:30:00Z'),
    });
  });

  it('crosses a month end', () => {
    expect(createdRange(null, '2026-02-28').lt).toEqual(new Date('2026-03-01T00:00:00.000Z'));
  });

  it('allows either end alone, or neither', () => {
    expect(createdRange('2026-09-01', null)).toEqual({ gte: new Date('2026-09-01T00:00:00Z') });
    expect(createdRange('', '')).toEqual({});
  });

  it.each([
    ['not-a-date', null],
    [null, 'nope'],
    [null, '2026-13-45'],
  ])('rejects %p to %p as bad input', (start, end) => {
    expect(() => createdRange(start, end)).toThrow(
      expect.objectContaining({
        message: 'Invalid date range',
        extensions: expect.objectContaining({ code: 'BAD_USER_INPUT' }),
      })
    );
  });
});
