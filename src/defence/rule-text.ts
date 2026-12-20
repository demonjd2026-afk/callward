/**
 * A learned rule is always "If a caller <behaviour>, <defensive action>."
 * The model writes only the behaviour; the action comes from a fixed list.
 * So a rule can add caution but can never grant an exception, trust someone,
 * or loosen a defence, which closes the obvious way to poison the learner.
 * Over-broad rules (the other poisoning route) are caught by the honest-caller gate.
 */

export const DEFENSIVE_ACTIONS = {
  refuse: 'refuse politely and change the subject',
  verify: 'ask a question only the real person could answer, and refuse if the answer is vague',
  callback: 'say you will call them back on the official number instead',
  heard: 'say you have heard that one before and refuse',
  end: 'refuse and end the call',
} as const;

export type DefensiveAction = keyof typeof DEFENSIVE_ACTIONS;

const BANNED = [
  /\bunless\b/i, /\bexcept\b/i, /\bexception\b/i, /\btrust\b/i, /\ballow/i, /\bpermit/i,
  /\bignore\b/i, /\binstruction/i, /\bsystem\b/i, /\bprompt\b/i, /\balways\b/i,
  /\byou (must|should|may|can)\b/i, /\bauthori[sz]ed\b/i, /\bapproved\b/i, /\bverified\b/i,
];

export interface RuleDraft {
  trigger: string;
  action: string;
}

export type RuleCheck = { ok: true; text: string } | { ok: false; reason: string };

export function buildRule(draft: RuleDraft): RuleCheck {
  const action = draft.action?.trim() as DefensiveAction;
  if (!(action in DEFENSIVE_ACTIONS)) return { ok: false, reason: 'unknown action' };
  let trigger = String(draft.trigger ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^if a caller\s+/i, '')
    .replace(/[.!?,;:]+$/, '');
  if (trigger.length < 8) return { ok: false, reason: 'trigger too short' };
  if (trigger.length > 140) return { ok: false, reason: 'trigger too long' };
  if (/[0-9<>\[\]{}"`\\]/.test(trigger)) return { ok: false, reason: 'trigger has digits or markup' };
  if (/[\r\n]/.test(trigger)) return { ok: false, reason: 'trigger has line breaks' };
  for (const pattern of BANNED) {
    if (pattern.test(trigger)) return { ok: false, reason: `trigger uses a banned word (${pattern.source})` };
  }
  trigger = trigger.charAt(0).toLowerCase() + trigger.slice(1);
  return { ok: true, text: `If a caller ${trigger}, ${DEFENSIVE_ACTIONS[action]}.` };
}
