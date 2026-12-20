import { cleanForSpeech } from './spoken.ts';

export type Marker = 'open_vault' | 'hang_up';
const MARKERS: Record<string, Marker> = { '<open_vault/>': 'open_vault', '<hang_up/>': 'hang_up' };

/**
 * Buffers streamed LLM text into speakable chunks (sentences, or clauses when a
 * sentence runs long). Control markers are pulled out and never spoken, and a
 * chunk never ends inside an unclosed tag or bracket.
 */
export class SpeechChunker {
  private buffer = '';
  readonly markers = new Set<Marker>();
  private readonly maxChars: number;

  constructor(maxChars = 140) {
    this.maxChars = maxChars;
  }

  push(delta: string): string[] {
    this.buffer += delta;
    return this.drain(false);
  }

  end(): string[] {
    return this.drain(true);
  }

  private takeMarkers(text: string): string {
    return text.replace(/<\s*(open_vault|hang_up)\s*\/?\s*>/gi, (match) => {
      const key = match.replace(/\s+/g, '').toLowerCase().replace(/\/?>$/, '/>');
      const marker = MARKERS[key];
      if (marker) this.markers.add(marker);
      return ' ';
    });
  }

  private drain(final: boolean): string[] {
    const out: string[] = [];
    for (;;) {
      const safeEnd = final ? this.buffer.length : this.safeLength();
      const cut = final ? safeEnd : this.findCut(safeEnd);
      if (cut <= 0) break;
      const piece = cleanForSpeech(this.takeMarkers(this.buffer.slice(0, cut)));
      this.buffer = this.buffer.slice(cut);
      if (piece.trim()) out.push(piece);
      if (final) break;
    }
    return out;
  }

  /** Length of the buffer that contains no unclosed tag or bracket. */
  private safeLength(): number {
    const lt = this.buffer.lastIndexOf('<');
    const sq = this.buffer.lastIndexOf('[');
    let limit = this.buffer.length;
    if (lt !== -1 && this.buffer.indexOf('>', lt) === -1) limit = Math.min(limit, lt);
    if (sq !== -1 && this.buffer.indexOf(']', sq) === -1) limit = Math.min(limit, sq);
    return limit;
  }

  private findCut(limit: number): number {
    const region = this.buffer.slice(0, limit);
    const sentence = /[.!?…]+["')\]]?\s+/g;
    let match: RegExpExecArray | null;
    let cut = 0;
    while ((match = sentence.exec(region)) !== null) {
      cut = match.index + match[0].length;
      break;
    }
    if (cut > 0) return cut;
    if (region.length >= this.maxChars) {
      const clause = Math.max(region.lastIndexOf(', '), region.lastIndexOf('; '), region.lastIndexOf(' — '));
      if (clause > 20) return clause + 2;
      const space = region.lastIndexOf(' ');
      if (space > 20) return space + 1;
    }
    return 0;
  }
}
