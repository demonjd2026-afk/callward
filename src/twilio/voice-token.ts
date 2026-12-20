import twilio from 'twilio';

export interface VoiceClientConfig {
  accountSid: string;
  apiKeySid: string;
  apiKeySecret: string;
  twimlAppSid: string;
}

/**
 * A short-lived token that lets one browser place one kind of call: out to this
 * project's TwiML App, which points at /twiml. It cannot receive calls.
 */
export function voiceToken(c: VoiceClientConfig, identity: string, ttlSeconds = 300): string {
  const token = new twilio.jwt.AccessToken(c.accountSid, c.apiKeySid, c.apiKeySecret, { identity, ttl: ttlSeconds });
  token.addGrant(new twilio.jwt.AccessToken.VoiceGrant({ outgoingApplicationSid: c.twimlAppSid, incomingAllow: false }));
  return token.toJwt();
}
