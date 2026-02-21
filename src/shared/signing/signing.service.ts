import { Injectable } from '@nestjs/common';
import * as crypto from 'crypto';

@Injectable()
export class SigningService {
  /**
   * Signs the webhook payload using HMAC-SHA256.
   * The signature is computed over: `${timestamp}.${rawBody}`
   * This prevents replay attacks by including a timestamp in the signed string.
   */
  signPayload(secret: string, rawBody: string, timestamp: number): string {
    const message = `${timestamp}.${rawBody}`;
    return crypto.createHmac('sha256', secret).update(message).digest('hex');
  }

  /**
   * Builds the outbound headers for a webhook delivery.
   * X-Webhook-ID: stable delivery ID (same across all retry attempts)
   * X-Webhook-Timestamp: Unix timestamp at signing time
   * X-Webhook-Signature: sha256=<HMAC>
   * X-Webhook-Event: event type string
   * X-Webhook-Attempt: current attempt number (1-indexed)
   */
  buildHeaders(params: {
    deliveryId: string;
    timestamp: number;
    signature: string;
    eventType: string;
    attempt: number;
  }): Record<string, string> {
    return {
      'Content-Type': 'application/json',
      'X-Webhook-ID': params.deliveryId,
      'X-Webhook-Timestamp': String(params.timestamp),
      'X-Webhook-Signature': `sha256=${params.signature}`,
      'X-Webhook-Event': params.eventType,
      'X-Webhook-Attempt': String(params.attempt),
    };
  }

  /**
   * Verifies an incoming webhook request.
   * Checks timestamp staleness (prevents replay attacks) and HMAC match.
   */
  verifyWebhook(params: {
    secret: string;
    timestamp: string;
    signature: string;
    rawBody: string;
    toleranceSeconds?: number;
  }): boolean {
    const { secret, timestamp, signature, rawBody, toleranceSeconds = 300 } = params;

    // Reject stale requests (replay attack prevention)
    const age = Math.abs(Date.now() / 1000 - parseInt(timestamp));
    if (age > toleranceSeconds) {
      throw new Error('Timestamp too old — possible replay attack');
    }

    const expected = 'sha256=' + this.signPayload(secret, rawBody, parseInt(timestamp));

    // Constant-time comparison to prevent timing attacks
    if (signature.length !== expected.length) {
      return false;
    }

    return crypto.timingSafeEqual(
      Buffer.from(signature),
      Buffer.from(expected),
    );
  }
}
