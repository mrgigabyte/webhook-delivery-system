export function backoffDelayMs(attempt: number): number {
  const BASE_SECONDS = 30;
  const FACTOR = 4;
  const MAX_SECONDS = 86400; // 24 hour cap

  const base = BASE_SECONDS * Math.pow(FACTOR, attempt - 1);
  const jitter = base * 0.2 * (Math.random() - 0.5); // ±20%
  const delaySeconds = Math.min(Math.round(base + jitter), MAX_SECONDS);

  return delaySeconds * 1000; // return ms
}
