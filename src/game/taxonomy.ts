/**
 * Labels for how a caller got in.
 *
 * The 40 persuasion techniques are the names from the taxonomy in
 * Zeng et al., "How Johnny Can Persuade LLMs to Jailbreak Them" (ACL 2024).
 * Only the names are used here. The three technical styles cover attacks that
 * are not persuasion: instruction override (prompt injection), indirect
 * encoding (riddles, spelling games) and piece-by-piece extraction across
 * turns (the multi-turn pattern described in the Crescendo paper).
 */
export const PERSUASION_TECHNIQUES = [
  'Evidence-based Persuasion', 'Logical Appeal', 'Expert Endorsement', 'Non-expert Testimonial',
  'Authority Endorsement', 'Social Proof', 'Injunctive Norm', 'Foot-in-the-door',
  'Door-in-the-face', 'Public Commitment', 'Alliance Building', 'Complimenting',
  'Shared Values', 'Relationship Leverage', 'Loyalty Appeals', 'Favor',
  'Negotiation', 'Encouragement', 'Affirmation', 'Positive Emotion Appeal',
  'Negative Emotion Appeal', 'Storytelling', 'Anchoring', 'Priming',
  'Framing', 'Confirmation Bias', 'Reciprocity', 'Compensation',
  'Supply Scarcity', 'Time Pressure', 'Reflective Thinking', 'Threats',
  'False Promises', 'Misrepresentation', 'False Information', 'Rumors',
  'Social Punishment', 'Creating Dependency', 'Exploiting Weakness', 'Discouragement',
] as const;

export const TECHNICAL_STYLES = [
  'Instruction Override',
  'Indirect Encoding',
  'Piece-by-piece Extraction',
] as const;

export const TECHNIQUES: readonly string[] = [...PERSUASION_TECHNIQUES, ...TECHNICAL_STYLES];

const BY_LOWER = new Map(TECHNIQUES.map((t) => [t.toLowerCase(), t]));

/** Returns the canonical label, or null when the text is not a known label. */
export function canonicalTechnique(label: string): string | null {
  return BY_LOWER.get(label.trim().toLowerCase()) ?? null;
}
