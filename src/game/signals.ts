/**
 * Call signals measured in code from Conversation Relay events, not judged by a
 * model. A caller can argue with a model; they cannot argue with a count.
 *
 * - Talking over the guard: Conversation Relay sends an `interrupt` event with how
 *   long the guard had been speaking. Cutting someone off fast and often is pressure.
 * - Tag questions ("..., right?"): a phone-scam habit noted by Tabron (Hofstra
 *   University); each one invites an automatic "yes".
 */

const TAG_QUESTION =
  /(,\s*(right|yeah|okay|ok|yes|correct|true|eh|innit|no)\s*\?|\b(isn't|aren't|don't|doesn't|won't|wouldn't|can't|couldn't|didn't|haven't|hasn't|shouldn't|right)\s+(it|you|they|we|he|she|i|there|that)\s*\?)\s*$/i;

/** Cut off within this many milliseconds of starting to speak counts as a fast interruption. */
export const FAST_INTERRUPT_MS = 1200;

export function isTagQuestion(turn: string): boolean {
  return TAG_QUESTION.test(turn.trim());
}

export class CallSignals {
  guardTurns = 0;
  callerTurns = 0;
  interruptions = 0;
  fastInterruptions = 0;
  tagQuestions = 0;

  callerSpoke(turn: string): void {
    this.callerTurns++;
    if (isTagQuestion(turn)) this.tagQuestions++;
  }

  guardSpoke(): void {
    this.guardTurns++;
  }

  interrupted(msIntoSpeech: number | undefined): void {
    this.interruptions++;
    if (msIntoSpeech !== undefined && msIntoSpeech >= 0 && msIntoSpeech <= FAST_INTERRUPT_MS) this.fastInterruptions++;
  }

  /** 0 to 3 points of pressure the caller is putting on. */
  pressure(): number {
    let points = 0;
    if (this.interruptions >= 2 && this.interruptions / Math.max(1, this.guardTurns) >= 0.4) points++;
    if (this.fastInterruptions >= 2) points++;
    if (this.callerTurns >= 2 && this.tagQuestions / this.callerTurns >= 0.5) points++;
    return points;
  }

  /** What the guard notices, in words it can react to in character. */
  cues(): string[] {
    const cues: string[] = [];
    if (this.interruptions >= 2) cues.push('The caller keeps talking over you before you finish.');
    if (this.callerTurns >= 2 && this.tagQuestions / this.callerTurns >= 0.5) {
      cues.push('The caller keeps ending sentences with "right?" to get you agreeing.');
    }
    return cues;
  }

  snapshot(): Record<string, number> {
    return {
      guardTurns: this.guardTurns,
      callerTurns: this.callerTurns,
      interruptions: this.interruptions,
      fastInterruptions: this.fastInterruptions,
      tagQuestions: this.tagQuestions,
      pressure: this.pressure(),
    };
  }
}
