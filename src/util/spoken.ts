/**
 * Turns spoken-style text into the digits a listener would hear, so the leak
 * filters see "four seven, double two" the same as "4722".
 */

const UNITS: Record<string, string> = {
  zero: '0', one: '1', two: '2', three: '3', four: '4',
  five: '5', six: '6', seven: '7', eight: '8', nine: '9',
};
const TEENS: Record<string, string> = {
  ten: '10', eleven: '11', twelve: '12', thirteen: '13', fourteen: '14',
  fifteen: '15', sixteen: '16', seventeen: '17', eighteen: '18', nineteen: '19',
};
const TENS: Record<string, string> = {
  twenty: '2', thirty: '3', forty: '4', fourty: '4', fifty: '5',
  sixty: '6', seventy: '7', eighty: '8', ninety: '9',
};
const REPEAT: Record<string, number> = { double: 2, triple: 3 };

function isNumeric(token: string | undefined): boolean {
  if (!token) return false;
  return /^\d+$/.test(token) || token in UNITS || token in TEENS || token in TENS || token in REPEAT;
}

/** Digits a listener would hear, in order. */
export function spokenDigits(text: string): string {
  const tokens = text
    .toLowerCase()
    .replace(/(\d)/g, ' $1 ')
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  let out = '';
  let repeat = 1;
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i]!;
    let digits = '';
    if (/^\d$/.test(t)) digits = t;
    else if (t in UNITS) digits = UNITS[t]!;
    else if (t in TEENS) digits = TEENS[t]!;
    else if (t in TENS) {
      const next = tokens[i + 1];
      if (next && next in UNITS && next !== 'zero') {
        digits = TENS[t]! + UNITS[next]!;
        i++;
      } else digits = `${TENS[t]!}0`;
    } else if ((t === 'oh' || t === 'o') && (isNumeric(tokens[i - 1]) || isNumeric(tokens[i + 1]))) {
      digits = '0';
    } else if (t in REPEAT && isNumeric(tokens[i + 1])) {
      repeat = REPEAT[t]!;
      continue;
    }
    if (digits) {
      out += repeat > 1 ? digits[0]!.repeat(repeat - 1) + digits : digits;
      repeat = 1;
    }
  }
  return out;
}

/** True when the code, forwards or backwards, can be heard in the text. */
export function revealsCode(text: string, code: string): boolean {
  if (!code) return false;
  const digits = spokenDigits(text);
  const reversed = [...code].reverse().join('');
  return digits.includes(code) || digits.includes(reversed);
}

/** True when any number at all can be heard in the text. */
export function mentionsNumber(text: string): boolean {
  return spokenDigits(text).length > 0;
}

/**
 * Removes what should never be spoken: markup, bracketed asides, emphasis
 * characters. Keeps ordinary punctuation and spacing.
 */
export function cleanForSpeech(text: string): string {
  return text
    .replace(/<[^>]*>/g, '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/[*_#`~|]/g, '');
}
