import { GraphQLError } from 'graphql';

/** `YYYY-MM-DD`, what the frontend's date pickers send. */
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

const parse = (value: string): Date => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new GraphQLError('Invalid date range', { extensions: { code: 'BAD_USER_INPUT' } });
  }
  return date;
};

/**
 * The `created` filter for a date range (#882). A date-only end such as `2026-09-12` parses
 * to midnight at the start of that day, so `lte` on it left the whole end day out. A date-only
 * end now covers the whole day (`lt` the next midnight, UTC). A full timestamp keeps `lte`.
 * Throws BAD_USER_INPUT for a value that isn't a date.
 */
export function createdRange(
  start: string | null | undefined,
  end: string | null | undefined
): { gte?: Date; lt?: Date; lte?: Date } {
  const range: { gte?: Date; lt?: Date; lte?: Date } = {};
  if (start) range.gte = parse(start);
  if (end) {
    const trimmed = end.trim();
    const date = parse(trimmed);
    if (DATE_ONLY.test(trimmed)) {
      range.lt = new Date(date.getTime() + 24 * 60 * 60 * 1000);
    } else {
      range.lte = date;
    }
  }
  return range;
}
