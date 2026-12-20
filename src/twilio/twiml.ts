function xml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export interface RelayTwimlOptions {
  relayUrl: string;
  actionUrl: string;
  ticket: string;
  ttsProvider: string;
  voice: string;
}

/** Connects the call to Conversation Relay. Keypad detection is on; the caller can interrupt with speech or keys. */
export function relayTwiml(o: RelayTwimlOptions): string {
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<Response>',
    `  <Connect action="${xml(o.actionUrl)}">`,
    `    <ConversationRelay url="${xml(o.relayUrl)}" language="en-US" ttsProvider="${xml(o.ttsProvider)}" voice="${xml(o.voice)}"`,
    '      dtmfDetection="true" interruptible="any" hints="vault,code,keypad,supervisor,dispatcher,badge,locksmith">',
    `      <Parameter name="ticket" value="${xml(o.ticket)}" />`,
    '    </ConversationRelay>',
    '  </Connect>',
    '</Response>',
  ].join('\n');
}

/** Says one line and hangs up, without starting a session. */
export function sayAndHangUp(message: string): string {
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<Response>',
    `  <Say>${xml(message)}</Say>`,
    '  <Hangup/>',
    '</Response>',
  ].join('\n');
}

export function hangUp(): string {
  return '<?xml version="1.0" encoding="UTF-8"?>\n<Response><Hangup/></Response>';
}
