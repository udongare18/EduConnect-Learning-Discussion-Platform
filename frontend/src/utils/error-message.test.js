import { describe, expect, it } from 'vitest';
import { userFacingErrorMessage } from './error-message.js';

describe('userFacingErrorMessage', () => {
  it('preserves known user-facing GraphQL errors', () => {
    expect(
      userFacingErrorMessage({
        errors: [
          {
            message: 'You are already enrolled in this course.',
            extensions: { code: 'CONFLICT' },
          },
        ],
      }),
    ).toBe('You are already enrolled in this course.');
  });

  it('hides raw network and internal GraphQL errors', () => {
    expect(
      userFacingErrorMessage(new TypeError('Failed to fetch from localhost:4000')),
    ).toBe('Something went wrong. Please try again.');
    expect(
      userFacingErrorMessage({
        errors: [
          {
            message: 'DatabaseError: connection refused',
            extensions: { code: 'INTERNAL_SERVER_ERROR' },
          },
        ],
      }),
    ).toBe('Something went wrong. Please try again.');
  });
});
