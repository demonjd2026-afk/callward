# Security

## Threat model

Callers are expected to attack the guards. That is the game. What they must not be able to do is reach anything outside it.

| Threat | Control |
|---|---|
| Forged webhooks or sessions | `X-Twilio-Signature` checked on `/twiml`, `/connect-action` and the WebSocket handshake. A one-time ticket, valid for 60 seconds and one CallSid, ties each WebSocket session to the signed webhook that started it. |
| Talking the system into opening the vault | Codes are checked in code, in constant time, from keypad input only. Level 4's model holds no secret; its request to open is refused unless a badge PIN no model has seen was keyed in. |
| Using the line to reach other people | No outbound calls or messages exist in the code. The only actions a model can take are speaking, hanging up, and (level 4) asking the controller. |
| Poisoning the learning loop | A rule is "If a caller <behaviour>, <action>" with the action from a fixed list, so it can only add caution. The behaviour text is checked: no digits, markup, exceptions or trust words. Over-broad rules fail the honest-caller check. Rules are capped at six per level. |
| Poisoning a guard's memory of a caller | The note is written by a separate model call, stripped of digits and markup, capped in length, and presented to the guard as notes, not instructions. |
| Cost abuse | Calls per caller per day, call length and concurrent calls are capped. The learner processes at most 20 break-ins an hour. LLM calls have token and time limits. |
| Speech injection into text-to-speech | Model output is stripped of tags and bracketed text before it is spoken. |
| Abuse of browser play | The `/play` WebSocket accepts only the site's own origin. Browser messages are rebuilt field by field, so a browser cannot send session-control messages, and an interruption can only shorten the guard's own words, never supply them. Sessions are capped per client, per day and at once, separately from phone calls, and messages are rate-limited. |
| Oversized input | Webhook bodies are capped at 16 KB, WebSocket messages at 64 KB, and one caller turn at 2,000 characters. |

## Privacy

- Phone numbers and browser addresses are never stored or logged. Callers are recognised by an HMAC of their number with a server secret; the scoreboard shows only the first four characters of it.
- Transcripts are stored only for levels a caller broke into, because the learning loop replays them. They are deleted after 30 days; the technique label and score stay.
- Each guard keeps a short note about each caller's past calls, so it can remember them next time.
- Browser play never sends audio to this server. The guard's voice and the optional microphone button use the browser's own speech features; only the recognised text is sent, exactly as if it had been typed. Some browsers, Chrome among them, send microphone audio to their vendor's speech service to recognise it. The microphone is used only while its button is pressed on.

## Reporting a problem

Please open a private security advisory on this repository rather than a public issue.
