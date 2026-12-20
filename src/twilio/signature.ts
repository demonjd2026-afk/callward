import twilio from 'twilio';

/** Verifies X-Twilio-Signature on a form-encoded webhook. */
export function validWebhook(
  authToken: string,
  signature: string | undefined,
  url: string,
  params: Record<string, string>,
): boolean {
  if (!signature) return false;
  return twilio.validateRequest(authToken, signature, url, params);
}

/**
 * Verifies X-Twilio-Signature on the Conversation Relay WebSocket handshake.
 * Twilio's docs say to validate it with the auth token and the request URL but
 * do not spell out the scheme, so both the wss:// address given in TwiML and
 * its https:// form are accepted. Either way the HMAC needs the auth token.
 */
export function validHandshake(authToken: string, signature: string | undefined, relayUrl: string): boolean {
  if (!signature) return false;
  const candidates = [relayUrl, relayUrl.replace(/^wss:/, 'https:').replace(/^ws:/, 'http:')];
  return candidates.some((url) => twilio.validateRequest(authToken, signature, url, {}));
}

/** Used by the simulator and tests to sign requests the way Twilio does. */
export function signFor(authToken: string, url: string, params: Record<string, string> = {}): string {
  return twilio.getExpectedTwilioSignature(authToken, url, params);
}
