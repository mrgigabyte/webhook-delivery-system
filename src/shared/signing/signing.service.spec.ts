import { SigningService } from '../../shared/signing/signing.service';

describe('SigningService', () => {
  let service: SigningService;

  beforeEach(() => {
    service = new SigningService();
  });

  describe('signPayload', () => {
    it('produces a consistent HMAC for the same inputs', () => {
      const secret = 'test-secret-key';
      const body = JSON.stringify({ id: 'evt_123', type: 'contact.created' });
      const timestamp = 1708508400;

      const sig1 = service.signPayload(secret, body, timestamp);
      const sig2 = service.signPayload(secret, body, timestamp);

      expect(sig1).toBe(sig2);
      expect(sig1).toHaveLength(64); // SHA-256 hex = 64 chars
    });

    it('produces different signatures for different secrets', () => {
      const body = JSON.stringify({ id: 'evt_123' });
      const timestamp = 1708508400;

      const sig1 = service.signPayload('secret-a', body, timestamp);
      const sig2 = service.signPayload('secret-b', body, timestamp);

      expect(sig1).not.toBe(sig2);
    });

    it('produces different signatures for different timestamps (replay protection)', () => {
      const secret = 'test-secret';
      const body = JSON.stringify({ id: 'evt_123' });

      const sig1 = service.signPayload(secret, body, 1708508400);
      const sig2 = service.signPayload(secret, body, 1708508401);

      expect(sig1).not.toBe(sig2);
    });
  });

  describe('buildHeaders', () => {
    it('returns all required webhook headers', () => {
      const headers = service.buildHeaders({
        deliveryId: 'whk_01HXY',
        timestamp: 1708508400,
        signature: 'abc123',
        eventType: 'contact.created',
        attempt: 1,
      });

      expect(headers['X-Webhook-ID']).toBe('whk_01HXY');
      expect(headers['X-Webhook-Timestamp']).toBe('1708508400');
      expect(headers['X-Webhook-Signature']).toBe('sha256=abc123');
      expect(headers['X-Webhook-Event']).toBe('contact.created');
      expect(headers['X-Webhook-Attempt']).toBe('1');
      expect(headers['Content-Type']).toBe('application/json');
    });
  });

  describe('verifyWebhook', () => {
    it('validates a correct signature', () => {
      const secret = 'my-secret';
      const body = JSON.stringify({ id: 'evt_123' });
      const timestamp = Math.floor(Date.now() / 1000);
      const signature = 'sha256=' + service.signPayload(secret, body, timestamp);

      const result = service.verifyWebhook({
        secret,
        timestamp: String(timestamp),
        signature,
        rawBody: body,
      });

      expect(result).toBe(true);
    });

    it('throws on stale timestamp', () => {
      const secret = 'my-secret';
      const body = JSON.stringify({ id: 'evt_123' });
      const staleTimestamp = Math.floor(Date.now() / 1000) - 600; // 10 min ago
      const signature = 'sha256=' + service.signPayload(secret, body, staleTimestamp);

      expect(() =>
        service.verifyWebhook({
          secret,
          timestamp: String(staleTimestamp),
          signature,
          rawBody: body,
        }),
      ).toThrow('Timestamp too old');
    });

    it('returns false for wrong signature', () => {
      const secret = 'my-secret';
      const body = JSON.stringify({ id: 'evt_123' });
      const timestamp = Math.floor(Date.now() / 1000);
      const badSignature = 'sha256=' + 'a'.repeat(64);

      const result = service.verifyWebhook({
        secret,
        timestamp: String(timestamp),
        signature: badSignature,
        rawBody: body,
      });

      expect(result).toBe(false);
    });
  });
});
