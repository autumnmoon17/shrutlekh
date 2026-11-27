// Spoken maths → LaTeX (printed script), Unicode (screen) and canonical words (read back aloud).
// Input is whatever Chrome's en-IN recogniser produced: words, digits and symbols mixed,
// e.g. "x squared plus 2x minus 8 equals 0", "X² + 2X - 8 = 0", "x^2+2x-8=0".
// A small lexer turns phrases into tokens; a recursive-descent parser builds a tree; three
// printers render it. Nothing the student said is dropped: unknown words stay as text.

export interface MathResult {
  latex: string;
  display: string;
  spoken: string;
  unknown: string[];
}

// ---------------------------------------------------------------- tokens

type Rel = '=' | 'neq' | '<' | '>' | 'leq' | 'geq';
type Op = '+' | '-' | 'pm' | 'times' | 'div';
type Tok =
  | { t: 'num'; v: string }
  | { t: 'var'; v: string }
  | { t: 'op'; v: Op }
  | { t: 'rel'; v: Rel }
  | { t: 'over' }
  | { t: 'lp' }
  | { t: 'rp' }
  | { t: 'pow2' }
  | { t: 'pow3' }
  | { t: 'pow' }
  | { t: 'root'; n: 2 | 3 }
  | { t: 'endroot' }
  | { t: 'frac' }
  | { t: 'endfrac' }
  | { t: 'deg' }
  | { t: 'pct' }
  | { t: 'fn'; v: string }
  | { t: 'conj'; v: string }
  | { t: 'word'; v: string };

const op = (v: Op): Tok => ({ t: 'op', v });
const rel = (v: Rel): Tok => ({ t: 'rel', v });
const vr = (v: string): Tok => ({ t: 'var', v });
const conj = (v: string): Tok => ({ t: 'conj', v });

/** Phrase table; longer phrases are tried first. */
const PHRASES: [string, Tok][] = [
  ['plus or minus', op('pm')],
  ['plus minus', op('pm')],
  ['is not equal to', rel('neq')],
  ['not equal to', rel('neq')],
  ['does not equal', rel('neq')],
  ['is not equal', rel('neq')],
  ['not equal', rel('neq')],
  ['is less than or equal to', rel('leq')],
  ['less than or equal to', rel('leq')],
  ['less than equal to', rel('leq')],
  ['is greater than or equal to', rel('geq')],
  ['greater than or equal to', rel('geq')],
  ['greater than equal to', rel('geq')],
  ['is less than', rel('<')],
  ['less than', rel('<')],
  ['is greater than', rel('>')],
  ['greater than', rel('>')],
  ['more than', rel('>')],
  ['is equal to', rel('=')],
  ['is equals to', rel('=')],
  ['equal to', rel('=')],
  ['equals to', rel('=')],
  ['is equal', rel('=')],
  ['equals', rel('=')],
  ['equal', rel('=')],
  ['is', rel('=')],
  ['barabar hai', rel('=')],
  ['barabar', rel('=')],
  ['baraabar', rel('=')],
  ['multiplied by', op('times')],
  ['multiply by', op('times')],
  ['times', op('times')],
  ['into', op('times')],
  ['multiply', op('times')],
  ['guna', op('times')],
  ['divided by', op('div')],
  ['divide by', op('div')],
  ['divided', op('div')],
  ['divide', op('div')],
  ['bhag', op('div')],
  ['bhaag', op('div')],
  ['plus', op('+')],
  ['add', op('+')],
  ['jod', op('+')],
  ['minus', op('-')],
  ['negative', op('-')],
  ['subtract', op('-')],
  ['ghata', op('-')],
  ['open bracket', { t: 'lp' }],
  ['bracket open', { t: 'lp' }],
  ['open brackets', { t: 'lp' }],
  ['open parenthesis', { t: 'lp' }],
  ['open paren', { t: 'lp' }],
  ['left bracket', { t: 'lp' }],
  ['close bracket', { t: 'rp' }],
  ['bracket close', { t: 'rp' }],
  ['close brackets', { t: 'rp' }],
  ['close parenthesis', { t: 'rp' }],
  ['close paren', { t: 'rp' }],
  ['right bracket', { t: 'rp' }],
  ['square root of', { t: 'root', n: 2 }],
  ['square root', { t: 'root', n: 2 }],
  ['under root', { t: 'root', n: 2 }],
  ['root of', { t: 'root', n: 2 }],
  ['root', { t: 'root', n: 2 }],
  ['cube root of', { t: 'root', n: 3 }],
  ['cube root', { t: 'root', n: 3 }],
  ['end root', { t: 'endroot' }],
  ['end of root', { t: 'endroot' }],
  ['close root', { t: 'endroot' }],
  ['end fraction', { t: 'endfrac' }],
  ['end of fraction', { t: 'endfrac' }],
  ['close fraction', { t: 'endfrac' }],
  ['fraction', { t: 'frac' }],
  ['over', { t: 'over' }],
  ['by', { t: 'over' }],
  ['squared', { t: 'pow2' }],
  ['square', { t: 'pow2' }],
  ['ka varg', { t: 'pow2' }],
  ['cubed', { t: 'pow3' }],
  ['cube', { t: 'pow3' }],
  ['ka ghan', { t: 'pow3' }],
  ['raised to the power of', { t: 'pow' }],
  ['raised to the power', { t: 'pow' }],
  ['raised to power', { t: 'pow' }],
  ['raised to', { t: 'pow' }],
  ['to the power of', { t: 'pow' }],
  ['to the power', { t: 'pow' }],
  ['to power', { t: 'pow' }],
  ['power', { t: 'pow' }],
  ['degrees', { t: 'deg' }],
  ['degree', { t: 'deg' }],
  ['percent', { t: 'pct' }],
  ['per cent', { t: 'pct' }],
  ['sine of', { t: 'fn', v: 'sin' }],
  ['sine', { t: 'fn', v: 'sin' }],
  ['sin', { t: 'fn', v: 'sin' }],
  ['cosine of', { t: 'fn', v: 'cos' }],
  ['cosine', { t: 'fn', v: 'cos' }],
  ['cos', { t: 'fn', v: 'cos' }],
  ['tan of', { t: 'fn', v: 'tan' }],
  ['tan', { t: 'fn', v: 'tan' }],
  ['log of', { t: 'fn', v: 'log' }],
  ['log', { t: 'fn', v: 'log' }],
  ['or', conj('or')],
  ['and', conj('and')],
  ['therefore', conj('therefore')],
  ['hence', conj('hence')],
  ['so', conj('so')],
  ['comma', conj(',')],
  ['ya', conj('or')],
  ['aur', conj('and')],
  ['pi', vr('π')],
  ['pie', vr('π')],
  ['theta', vr('θ')],
  ['alpha', vr('α')],
  ['beta', vr('β')],
  ['ex', vr('x')],
  ['why', vr('y')],
  ['zed', vr('z')],
  ['zee', vr('z')],
  ['bee', vr('b')],
  ['see', vr('c')],
  ['sea', vr('c')],
  ['dee', vr('d')],
];
const PHRASE_WORDS = PHRASES.map(([p, tok]) => [p.split(' '), tok] as const).sort((a, b) => b[0].length - a[0].length);

const FILLERS = new Set(['the', 'um', 'uh', 'hmm', 'then', 'of', 'value', 'answer', 'we', 'get']);

const UNITS: Record<string, number> = {
  zero: 0, oh: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18,
  nineteen: 19, twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};
const SCALES: Record<string, number> = { hundred: 100, thousand: 1000, lakh: 100000 };
const isNumWord = (w: string) => w in UNITS || w in SCALES;
const DIGIT_WORD = (w: string): string | null => (/^\d+$/.test(w) ? w : w in UNITS && UNITS[w] < 10 ? String(UNITS[w]) : null);

const SUPER: Record<string, string> = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9' };

function preprocess(input: string): string {
  let s = ` ${input.toLowerCase()} `;
  s = s.replace(/(\d),(\d{3})/g, '$1$2'); // 1,000 → 1000
  s = s.replace(/[⁰¹⁴-⁹]+/g, (m) => ` to the power ${[...m].map((c) => SUPER[c]).join('')} `);
  s = s
    .replace(/²/g, ' squared ')
    .replace(/³/g, ' cubed ')
    .replace(/±/g, ' plus or minus ')
    .replace(/≠/g, ' not equal to ')
    .replace(/≤/g, ' less than or equal to ')
    .replace(/≥/g, ' greater than or equal to ')
    .replace(/</g, ' less than ')
    .replace(/>/g, ' greater than ')
    .replace(/=/g, ' equals ')
    .replace(/\+/g, ' plus ')
    .replace(/[−–—-]/g, ' minus ')
    .replace(/[×*]/g, ' times ')
    .replace(/÷/g, ' divided by ')
    .replace(/\//g, ' over ')
    .replace(/\^/g, ' to the power ')
    .replace(/\(/g, ' open bracket ')
    .replace(/\)/g, ' close bracket ')
    .replace(/√/g, ' square root of ')
    .replace(/∛/g, ' cube root of ')
    .replace(/π/g, ' pi ')
    .replace(/θ/g, ' theta ')
    .replace(/°/g, ' degrees ')
    .replace(/%/g, ' percent ');
  s = s.replace(/(?<!\d)\.|\.(?!\d)/g, ' '); // keep decimal points only
  s = s.replace(/[,;:!?"'“”‘’]/g, ' ');
  s = s.replace(/(\d)([a-z])/g, '$1 $2'); // 2x → 2 x
  s = s.replace(/\b([a-z])(\d)\b/g, '$1 squared_$2'); // x2 → x to the power 2 (handled below)
  return s.replace(/\s+/g, ' ').trim();
}

const STOP_SPLIT = new Set(['an', 'am', 'as', 'at', 'be', 'do', 'go', 'he', 'if', 'in', 'it', 'me', 'my', 'no', 'on', 'to', 'up', 'us', 'we', 'yes', 'all', 'can', 'not', 'are', 'was', 'its', 'any', 'one', 'two', 'six', 'ten', 'and', 'the']);

function lex(input: string): Tok[] {
  const w = preprocess(input).split(' ').filter(Boolean);
  const out: Tok[] = [];
  let i = 0;
  while (i < w.length) {
    // "x2" written by the recogniser for "x squared": the preprocessor marked it.
    const sq = w[i].match(/^squared_(\d)$/);
    if (sq) {
      out.push({ t: 'pow' }, { t: 'num', v: sq[1] });
      i++;
      continue;
    }
    // Numbers: digits or number words, with "point" decimals.
    const n = readNumber(w, i);
    if (n) {
      out.push({ t: 'num', v: n.v });
      i = n.next;
      continue;
    }
    let matched = false;
    for (const [words, tok] of PHRASE_WORDS) {
      if (words.every((x, k) => w[i + k] === x)) {
        out.push(tok);
        i += words.length;
        matched = true;
        break;
      }
    }
    if (matched) continue;
    const word = w[i++];
    if (/^[a-z]$/.test(word)) out.push(vr(word));
    else if (/^[a-z]{2,3}$/.test(word) && !STOP_SPLIT.has(word)) word.split('').forEach((c) => out.push(vr(c)));
    else if (!FILLERS.has(word)) out.push({ t: 'word', v: word });
  }
  return out;
}

function readNumber(w: string[], i: number): { v: string; next: number } | null {
  let j = i;
  let v: string;
  if (/^\d+(\.\d+)?$/.test(w[j] ?? '')) {
    v = w[j++];
  } else if (isNumWord(w[j] ?? '') && !(w[j] === 'oh' && !/^\d|point/.test(w[j + 1] ?? ''))) {
    let total = 0;
    let cur = 0;
    let any = false;
    while (j < w.length) {
      const x = w[j];
      if (x in UNITS) {
        cur += UNITS[x];
        any = true;
        j++;
      } else if (x in SCALES && any) {
        cur = (cur || 1) * SCALES[x];
        if (SCALES[x] >= 1000) {
          total += cur;
          cur = 0;
        }
        j++;
      } else if (x === 'and' && any && isNumWord(w[j + 1] ?? '') && w[j - 1] in SCALES) {
        j++;
      } else break;
    }
    if (!any) return null;
    v = String(total + cur);
  } else return null;
  // Decimal part: "point 5", "point one four".
  if (w[j] === 'point' && DIGIT_WORD(w[j + 1] ?? '') !== null) {
    j++;
    let frac = '';
    let d: string | null;
    while (j < w.length && (d = DIGIT_WORD(w[j])) !== null) {
      frac += d;
      j++;
    }
    v = `${v.split('.')[0]}.${frac}`;
  }
  return { v, next: j };
}

// ---------------------------------------------------------------- tree

type Node =
  | { k: 'num'; v: string }
  | { k: 'var'; v: string }
  | { k: 'word'; v: string }
  | { k: 'group'; e: Node }
  | { k: 'pow'; b: Node; e: Node }
  | { k: 'root'; n: 2 | 3; e: Node }
  | { k: 'frac'; a: Node; b: Node; explicit: boolean }
  | { k: 'deg'; e: Node }
  | { k: 'pct'; e: Node }
  | { k: 'fn'; f: string; e: Node }
  | { k: 'neg'; op: '-' | '+' | 'pm'; e: Node }
  | { k: 'prod'; items: Node[] }
  | { k: 'chain'; items: Node[]; ops: string[] }
  | { k: 'list'; items: Node[]; conj: string[] };

type Stop = (t: Tok) => boolean;
const never: Stop = () => false;

class Parser {
  i = 0;
  constructor(private toks: Tok[]) {}
  peek(): Tok | undefined {
    return this.toks[this.i];
  }
  take(): Tok {
    return this.toks[this.i++];
  }
  hasAhead(t: Tok['t']): boolean {
    return this.toks.slice(this.i).some((x) => x.t === t);
  }

  top(): Node {
    const items: Node[] = [];
    const conjs: string[] = [];
    while (this.peek()) {
      const before = this.i;
      const r = this.relation(never);
      if (r) items.push(r);
      const t = this.peek();
      if (t?.t === 'conj') {
        this.take();
        if (items.length) conjs.push(t.v);
      } else if (t && this.i === before) {
        // A token no rule can start with (e.g. a stray "close bracket"): keep it as text.
        this.take();
        items.push({ k: 'word', v: tokText(t) });
        conjs.push('');
      }
    }
    while (conjs.length >= items.length && conjs.length) conjs.pop();
    if (items.length === 1) return items[0];
    return { k: 'list', items, conj: conjs };
  }

  relation(stop: Stop): Node | null {
    const first = this.sum(stop);
    if (!first) return null;
    const items = [first];
    const ops: string[] = [];
    for (let t = this.peek(); t && t.t === 'rel' && !stop(t); t = this.peek()) {
      this.take();
      const r = this.sum(stop);
      if (!r) break;
      ops.push(t.v);
      items.push(r);
    }
    return items.length === 1 ? first : { k: 'chain', items, ops };
  }

  sum(stop: Stop): Node | null {
    const first = this.term(stop);
    if (!first) return null;
    const items = [first];
    const ops: string[] = [];
    for (let t = this.peek(); t && t.t === 'op' && (t.v === '+' || t.v === '-' || t.v === 'pm') && !stop(t); t = this.peek()) {
      this.take();
      const r = this.term(stop);
      if (!r) break;
      ops.push(t.v);
      items.push(r);
    }
    return items.length === 1 ? first : { k: 'chain', items, ops };
  }

  term(stop: Stop): Node | null {
    // Leading sign: "minus b", "plus or minus root 2".
    const t0 = this.peek();
    if (t0 && t0.t === 'op' && (t0.v === '-' || t0.v === '+' || t0.v === 'pm') && !stop(t0)) {
      this.take();
      const e = this.term(stop);
      return e ? { k: 'neg', op: t0.v, e } : { k: 'word', v: t0.v === '-' ? 'minus' : 'plus' };
    }
    const first = this.fracRun(stop);
    if (!first) return null;
    const items = [first];
    const ops: string[] = [];
    for (let t = this.peek(); t && t.t === 'op' && (t.v === 'times' || t.v === 'div') && !stop(t); t = this.peek()) {
      this.take();
      const r = this.fracRun(stop) ?? this.term(stop);
      if (!r) break;
      ops.push(t.v);
      items.push(r);
    }
    return items.length === 1 ? first : { k: 'chain', items, ops };
  }

  fracRun(stop: Stop): Node | null {
    let a = this.mono(stop);
    if (!a) return null;
    for (let t = this.peek(); t && t.t === 'over' && !stop(t); t = this.peek()) {
      this.take();
      const b = this.mono(stop) ?? this.term(stop);
      if (!b) break;
      a = { k: 'frac', a, b, explicit: false };
    }
    return a;
  }

  mono(stop: Stop): Node | null {
    const items: Node[] = [];
    for (let t = this.peek(); t && !stop(t) && startsAtom(t); t = this.peek()) {
      const p = this.postfix(stop);
      if (!p) break;
      items.push(p);
    }
    if (!items.length) return null;
    return items.length === 1 ? items[0] : { k: 'prod', items };
  }

  postfix(stop: Stop): Node | null {
    let a = this.atom(stop);
    if (!a) return null;
    for (let t = this.peek(); t && !stop(t); t = this.peek()) {
      if (t.t === 'pow2' || t.t === 'pow3') {
        this.take();
        a = { k: 'pow', b: a, e: { k: 'num', v: t.t === 'pow2' ? '2' : '3' } };
      } else if (t.t === 'pow') {
        this.take();
        const sign = this.peek();
        let e: Node | null;
        if (sign?.t === 'op' && sign.v === '-') {
          this.take();
          const x = this.postfix(stop);
          e = x ? { k: 'neg', op: '-', e: x } : null;
        } else e = this.atom(stop);
        if (!e) break;
        a = { k: 'pow', b: a, e };
      } else if (t.t === 'deg') {
        this.take();
        a = { k: 'deg', e: a };
      } else if (t.t === 'pct') {
        this.take();
        a = { k: 'pct', e: a };
      } else break;
    }
    return a;
  }

  atom(stop: Stop): Node | null {
    const t = this.peek();
    if (!t || stop(t)) return null;
    switch (t.t) {
      case 'num':
        this.take();
        return { k: 'num', v: t.v };
      case 'var':
        this.take();
        return { k: 'var', v: t.v };
      case 'word':
        this.take();
        return { k: 'word', v: t.v };
      case 'lp': {
        this.take();
        const e = this.relation((x) => x.t === 'rp') ?? { k: 'word', v: '' };
        if (this.peek()?.t === 'rp') this.take();
        return { k: 'group', e };
      }
      case 'root': {
        this.take();
        let e: Node | null;
        if (this.hasAhead('endroot')) {
          e = this.relation((x) => x.t === 'endroot' || stop(x));
          if (this.peek()?.t === 'endroot') this.take();
        } else {
          const s = this.peek();
          if (s?.t === 'op' && s.v === '-') {
            this.take();
            const x = this.postfix(stop);
            e = x ? { k: 'neg', op: '-', e: x } : null;
          } else e = this.postfix(stop);
        }
        return { k: 'root', n: t.n, e: e ?? { k: 'word', v: '' } };
      }
      case 'frac': {
        this.take();
        const a = this.relation((x) => x.t === 'over' || x.t === 'endfrac' || stop(x)) ?? { k: 'word', v: '' };
        if (this.peek()?.t === 'over') this.take();
        const b = this.relation((x) => x.t === 'endfrac' || stop(x)) ?? { k: 'word', v: '' };
        if (this.peek()?.t === 'endfrac') this.take();
        return { k: 'frac', a, b, explicit: true };
      }
      case 'fn': {
        this.take();
        const e = this.postfix(stop) ?? { k: 'word', v: '' };
        return { k: 'fn', f: t.v, e };
      }
      default:
        return null;
    }
  }
}

function startsAtom(t: Tok): boolean {
  return ['num', 'var', 'word', 'lp', 'root', 'frac', 'fn'].includes(t.t);
}

function tokText(t: Tok): string {
  switch (t.t) {
    case 'rp':
      return 'close bracket';
    case 'endroot':
      return 'end root';
    case 'endfrac':
      return 'end fraction';
    case 'over':
      return 'over';
    case 'pow':
      return 'power';
    default:
      return 'v' in t ? String(t.v) : t.t;
  }
}

// ---------------------------------------------------------------- printers

const GREEK_TEX: Record<string, string> = { 'π': '\\pi', 'θ': '\\theta', 'α': '\\alpha', 'β': '\\beta' };
const GREEK_SAY: Record<string, string> = { 'π': 'pi', 'θ': 'theta', 'α': 'alpha', 'β': 'beta' };
const OPS: Record<string, { tex: string; show: string; say: string }> = {
  '+': { tex: '+', show: '+', say: 'plus' },
  '-': { tex: '-', show: '−', say: 'minus' },
  pm: { tex: '\\pm', show: '±', say: 'plus or minus' },
  times: { tex: '\\times', show: '×', say: 'times' },
  div: { tex: '\\div', show: '÷', say: 'divided by' },
  '=': { tex: '=', show: '=', say: 'equals' },
  neq: { tex: '\\neq', show: '≠', say: 'is not equal to' },
  '<': { tex: '<', show: '<', say: 'is less than' },
  '>': { tex: '>', show: '>', say: 'is greater than' },
  leq: { tex: '\\leq', show: '≤', say: 'is less than or equal to' },
  geq: { tex: '\\geq', show: '≥', say: 'is greater than or equal to' },
};
const CONJ: Record<string, { tex: string; show: string; say: string }> = {
  or: { tex: '\\quad\\text{or}\\quad', show: ' or ', say: 'or' },
  and: { tex: '\\quad\\text{and}\\quad', show: ' and ', say: 'and' },
  therefore: { tex: '\\quad\\therefore\\quad', show: ' ∴ ', say: 'therefore' },
  hence: { tex: '\\quad\\text{hence}\\quad', show: ' hence ', say: 'hence' },
  so: { tex: '\\quad\\text{so}\\quad', show: ' so ', say: 'so' },
  ',': { tex: ',\\quad', show: ', ', say: 'comma' },
  '': { tex: '\\ ', show: ' ', say: '' },
};
const FN_SAY: Record<string, string> = { sin: 'sine of', cos: 'cos of', tan: 'tan of', log: 'log of' };

const SUP_CHARS: Record<string, string> = {
  '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻', '+': '⁺',
  n: 'ⁿ', i: 'ⁱ', x: 'ˣ', y: 'ʸ', a: 'ᵃ', b: 'ᵇ', c: 'ᶜ', d: 'ᵈ', e: 'ᵉ', k: 'ᵏ', m: 'ᵐ', t: 'ᵗ',
};

/** Atomic nodes need no brackets or "end" markers when read or printed. */
function atomic(n: Node): boolean {
  if (n.k === 'num' || n.k === 'var' || n.k === 'word' || n.k === 'group') return true;
  if (n.k === 'pow' || n.k === 'deg' || n.k === 'pct') return atomic(n.k === 'pow' ? n.b : n.e);
  if (n.k === 'prod') return n.items.every((x) => x.k === 'num' || x.k === 'var' || x.k === 'pow');
  return false;
}

/** Brackets the student said only to group an exponent or a fraction part are not printed. */
const unwrap = (n: Node): Node => (n.k === 'group' ? n.e : n);

function tex(n: Node): string {
  switch (n.k) {
    case 'num':
      return n.v;
    case 'var':
      return GREEK_TEX[n.v] ?? n.v;
    case 'word':
      return n.v ? `\\text{${n.v.replace(/[{}\\]/g, '')}}` : '';
    case 'group':
      return `\\left(${tex(n.e)}\\right)`;
    case 'pow': {
      const b = n.b.k === 'num' || n.b.k === 'var' || n.b.k === 'group' ? tex(n.b) : `{${tex(n.b)}}`;
      return `${b}^{${tex(unwrap(n.e))}}`;
    }
    case 'root':
      return n.n === 3 ? `\\sqrt[3]{${tex(n.e)}}` : `\\sqrt{${tex(n.e)}}`;
    case 'frac':
      return `\\frac{${tex(unwrap(n.a))}}{${tex(unwrap(n.b))}}`;
    case 'deg':
      return `${tex(n.e)}^{\\circ}`;
    case 'pct':
      return `${tex(n.e)}\\%`;
    case 'fn':
      return `\\${n.f}${atomic(n.e) ? ' ' + tex(n.e) : `\\left(${tex(n.e)}\\right)`}`;
    case 'neg':
      return `${OPS[n.op].tex}${n.op === 'pm' ? ' ' : ''}${tex(n.e)}`;
    case 'prod':
      return n.items
        .map((x, i) => (i > 0 && x.k === 'num' && (n.items[i - 1].k === 'num' || n.items[i - 1].k === 'pow') ? `\\cdot ${tex(x)}` : tex(x)))
        .join('')
        .replace(/(\\text\{[^}]*\})(?=[^\s])/g, '$1\\ ');
    case 'chain':
      return n.items.map((x, i) => (i ? ` ${OPS[n.ops[i - 1]].tex} ` : '') + tex(x)).join('');
    case 'list':
      return n.items.map((x, i) => (i ? ` ${CONJ[n.conj[i - 1] ?? '']?.tex ?? '\\ '} ` : '') + tex(x)).join('');
  }
}

function sup(s: string): string | null {
  const chars = [...s];
  if (chars.length > 3 || !chars.every((c) => c in SUP_CHARS)) return null;
  return chars.map((c) => SUP_CHARS[c]).join('');
}

function show(n: Node): string {
  switch (n.k) {
    case 'num':
    case 'var':
      return n.v;
    case 'word':
      return n.v;
    case 'group':
      return `(${show(n.e)})`;
    case 'pow': {
      const e = show(unwrap(n.e));
      const s = sup(e.replace(/−/g, '-'));
      const b = atomic(n.b) && n.b.k !== 'prod' ? show(n.b) : `(${show(n.b)})`;
      return s ? `${b}${s}` : `${b}^(${e})`;
    }
    case 'root':
      return `${n.n === 3 ? '∛' : '√'}${atomic(n.e) && n.e.k !== 'prod' ? show(n.e) : `(${show(n.e)})`}`;
    case 'frac': {
      const a = atomic(n.a) ? show(n.a) : `(${show(n.a)})`;
      const b = atomic(n.b) ? show(n.b) : `(${show(n.b)})`;
      return `${a}/${b}`;
    }
    case 'deg':
      return `${show(n.e)}°`;
    case 'pct':
      return `${show(n.e)}%`;
    case 'fn':
      return `${n.f} ${atomic(n.e) ? show(n.e) : `(${show(n.e)})`}`;
    case 'neg':
      return `${OPS[n.op].show}${show(n.e)}`;
    case 'prod':
      return n.items
        .map((x, i) => {
          const prev = n.items[i - 1];
          if (!prev) return show(x);
          if (x.k === 'num' && (prev.k === 'num' || prev.k === 'pow')) return ` · ${show(x)}`;
          if (x.k === 'word' || prev.k === 'word') return ` ${show(x)}`;
          return show(x);
        })
        .join('');
    case 'chain':
      return n.items.map((x, i) => (i ? ` ${OPS[n.ops[i - 1]].show} ` : '') + show(x)).join('');
    case 'list':
      return n.items.map((x, i) => (i ? CONJ[n.conj[i - 1] ?? '']?.show ?? ' ' : '') + show(x)).join('');
  }
}

function say(n: Node): string {
  switch (n.k) {
    case 'num':
      return n.v;
    case 'var':
      return GREEK_SAY[n.v] ?? n.v;
    case 'word':
      return n.v;
    case 'group':
      return `open bracket ${say(n.e)} close bracket`;
    case 'pow': {
      const b = say(n.b);
      if (n.e.k === 'num' && n.e.v === '2') return `${b} squared`;
      if (n.e.k === 'num' && n.e.v === '3') return `${b} cubed`;
      return `${b} to the power ${say(n.e)}`;
    }
    case 'root': {
      const name = n.n === 3 ? 'cube root of' : 'square root of';
      return atomic(n.e) ? `${name} ${say(n.e)}` : `${name} ${say(n.e)}, end root`;
    }
    case 'frac':
      return atomic(n.a) && atomic(n.b) && !n.explicit
        ? `${say(n.a)} over ${say(n.b)}`
        : `fraction, ${say(n.a)}, over, ${say(n.b)}, end fraction`;
    case 'deg':
      return `${say(n.e)} degrees`;
    case 'pct':
      return `${say(n.e)} percent`;
    case 'fn':
      return `${FN_SAY[n.f] ?? n.f} ${say(n.e)}`;
    case 'neg':
      return `${OPS[n.op].say} ${say(n.e)}`;
    case 'prod':
      return n.items.map(say).join(' ');
    case 'chain':
      return n.items.map((x, i) => (i ? ` ${OPS[n.ops[i - 1]].say} ` : '') + say(x)).join('');
    case 'list':
      return n.items
        .map((x, i) => {
          const c = i ? CONJ[n.conj[i - 1] ?? '']?.say ?? '' : '';
          return (c === 'comma' ? ', ' : c ? ` ${c} ` : i ? ' ' : '') + say(x);
        })
        .join('');
  }
}

function collectUnknown(n: Node, out: string[]) {
  switch (n.k) {
    case 'word':
      if (n.v) out.push(n.v);
      return;
    case 'group':
    case 'root':
    case 'deg':
    case 'pct':
    case 'fn':
    case 'neg':
      return collectUnknown(n.e, out);
    case 'pow':
      collectUnknown(n.b, out);
      return collectUnknown(n.e, out);
    case 'frac':
      collectUnknown(n.a, out);
      return collectUnknown(n.b, out);
    case 'prod':
    case 'chain':
    case 'list':
      return n.items.forEach((x) => collectUnknown(x, out));
  }
}

export function spokenToMath(input: string): MathResult {
  const raw = (input ?? '').trim();
  if (!raw) return { latex: '', display: '', spoken: '', unknown: [] };
  try {
    const toks = lex(raw);
    if (!toks.length) return { latex: '', display: '', spoken: '', unknown: [] };
    const tree = new Parser(toks).top();
    const unknown: string[] = [];
    collectUnknown(tree, unknown);
    return {
      latex: tex(tree).replace(/\s+/g, ' ').trim(),
      display: show(tree).replace(/\s+/g, ' ').trim(),
      spoken: say(tree).replace(/\s+/g, ' ').replace(/\s+,/g, ',').trim(),
      unknown,
    };
  } catch {
    const safe = raw.replace(/[{}\\]/g, '');
    return { latex: `\\text{${safe}}`, display: raw, spoken: raw, unknown: raw.split(/\s+/) };
  }
}
