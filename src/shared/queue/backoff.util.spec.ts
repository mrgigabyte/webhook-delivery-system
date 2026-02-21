import { backoffDelayMs } from '../../shared/queue/backoff.util';

describe('backoffDelayMs', () => {
  it('attempt 2 should be roughly 30 seconds (±20%)', () => {
    const delay = backoffDelayMs(2);
    expect(delay).toBeGreaterThanOrEqual(24_000);
    expect(delay).toBeLessThanOrEqual(36_000);
  });

  it('attempt 3 should be roughly 2 minutes', () => {
    const delay = backoffDelayMs(3);
    expect(delay).toBeGreaterThanOrEqual(96_000);
    expect(delay).toBeLessThanOrEqual(144_000);
  });

  it('caps at 24 hours maximum', () => {
    const delay = backoffDelayMs(20); // way beyond 7 attempts
    expect(delay).toBeLessThanOrEqual(86_400_000);
  });

  it('grows exponentially across attempts', () => {
    const delays = [2, 3, 4, 5].map((a) => backoffDelayMs(a));
    for (let i = 1; i < delays.length; i++) {
      expect(delays[i]).toBeGreaterThan(delays[i - 1]);
    }
  });
});
