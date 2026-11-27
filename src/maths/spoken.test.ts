import { describe, expect, it } from 'vitest';
import { spokenToMath } from './spoken';

const m = spokenToMath;

describe('the core example in every form the recogniser produces', () => {
  const want = { latex: 'x^{2} + 2x - 8 = 0', display: 'x² + 2x − 8 = 0', spoken: 'x squared plus 2 x minus 8 equals 0' };
  it.each([
    'x squared plus 2x minus 8 equals 0',
    'x squared plus 2 x minus 8 equals zero',
    'X squared + 2X - 8 = 0',
    'x square + 2 x − 8 = 0',
    'x² + 2x - 8 = 0',
    'x^2+2x-8=0',
    'x squared plus 2x minus 8 is equal to 0',
    'ex squared plus two ex minus eight equals zero',
  ])('%s', (input) => {
    const r = m(input);
    expect({ latex: r.latex, display: r.display, spoken: r.spoken }).toEqual(want);
    expect(r.unknown).toEqual([]);
  });
});

describe('numbers', () => {
  it('reads number words, compounds and decimals', () => {
    expect(m('two x plus three equals seven').display).toBe('2x + 3 = 7');
    expect(m('twenty five').latex).toBe('25');
    expect(m('one hundred and five').latex).toBe('105');
    expect(m('two thousand three hundred').latex).toBe('2300');
    expect(m('2 point 5 times 4').display).toBe('2.5 × 4');
    expect(m('three point one four').latex).toBe('3.14');
    expect(m('2.5 plus 1,000').latex).toBe('2.5 + 1000');
  });
});

describe('operators and relations', () => {
  it('handles times, into, divided by, plus or minus', () => {
    expect(m('x into y').latex).toBe('x \\times y');
    expect(m('6 divided by 3 equals 2').display).toBe('6 ÷ 3 = 2');
    expect(m('a plus or minus b').display).toBe('a ± b');
    expect(m('a plus minus b').latex).toBe('a \\pm b');
    expect(m('3 multiplied by 4').spoken).toBe('3 times 4');
  });
  it('handles inequalities', () => {
    expect(m('x is not equal to 0').display).toBe('x ≠ 0');
    expect(m('x less than or equal to 5').latex).toBe('x \\leq 5');
    expect(m('x is greater than 2').display).toBe('x > 2');
    expect(m('y ≥ 3').spoken).toBe('y is greater than or equal to 3');
  });
  it('handles a leading minus and negative numbers', () => {
    expect(m('minus 4').display).toBe('−4');
    expect(m('x equals negative 4').latex).toBe('x = -4');
  });
});

describe('powers', () => {
  it('reads squared, cubed and general powers', () => {
    expect(m('3 x cube').display).toBe('3x³');
    expect(m('x to the power 3').latex).toBe('x^{3}');
    expect(m('x raised to the power of n').display).toBe('xⁿ');
    expect(m('x to the power 5').spoken).toBe('x to the power 5');
    expect(m('x to the power minus 1').display).toBe('x⁻¹');
    expect(m('x to the power open bracket n plus 1 close bracket').latex).toBe('x^{n + 1}');
    expect(m('x to the power open bracket n plus 1 close bracket').display).toBe('x^(n + 1)');
    expect(m('x ka varg').latex).toBe('x^{2}');
  });
});

describe('roots', () => {
  it('scopes the radicand to one atom without "end root"', () => {
    expect(m('square root of 16').latex).toBe('\\sqrt{16}');
    expect(m('root 2').display).toBe('√2');
    expect(m('under root 2').latex).toBe('\\sqrt{2}');
    expect(m('cube root of 27').latex).toBe('\\sqrt[3]{27}');
    expect(m('square root of x squared').latex).toBe('\\sqrt{x^{2}}');
  });
  it('takes everything up to "end root"', () => {
    const r = m('square root of b squared minus 4 a c end root');
    expect(r.latex).toBe('\\sqrt{b^{2} - 4ac}');
    expect(r.display).toBe('√(b² − 4ac)');
    expect(r.spoken).toBe('square root of b squared minus 4 a c, end root');
  });
});

describe('fractions', () => {
  it('binds over and by to the neighbouring terms', () => {
    expect(m('a over b').latex).toBe('\\frac{a}{b}');
    expect(m('3 by 4').latex).toBe('\\frac{3}{4}');
    expect(m('2x over 3').display).toBe('2x/3');
    expect(m('2x over 3').spoken).toBe('2 x over 3');
    expect(m('open bracket x plus 1 close bracket over 2').latex).toBe('\\frac{x + 1}{2}');
    expect(m('x plus 1 over 2').latex).toBe('x + \\frac{1}{2}');
  });
  it('supports explicit fraction … end fraction', () => {
    const r = m('fraction x plus 1 over 2 end fraction');
    expect(r.latex).toBe('\\frac{x + 1}{2}');
    expect(r.spoken).toBe('fraction, x plus 1, over, 2, end fraction');
  });
  it('writes the quadratic formula', () => {
    const r = m('x equals fraction minus b plus or minus square root of b squared minus 4 a c end root over 2 a end fraction');
    expect(r.latex).toBe('x = \\frac{-b \\pm \\sqrt{b^{2} - 4ac}}{2a}');
    expect(r.display).toBe('x = (−b ± √(b² − 4ac))/2a');
  });
});

describe('brackets, symbols and functions', () => {
  it('keeps brackets', () => {
    expect(m('2 open bracket x plus 1 close bracket').display).toBe('2(x + 1)');
    expect(m('(x + 1)(x - 2) = 0').display).toBe('(x + 1)(x − 2) = 0');
  });
  it('reads Greek letters, degrees and trig', () => {
    expect(m('pi r squared').display).toBe('πr²');
    expect(m('theta equals 30 degrees').latex).toBe('\\theta = 30^{\\circ}');
    expect(m('sin 30 degrees').display).toBe('sin 30°');
    expect(m('sin 30 degrees').spoken).toBe('sine of 30 degrees');
  });
  it('fixes common mishearings of letters', () => {
    expect(m('why equals 2 ex').display).toBe('y = 2x');
    expect(m('bee squared minus 4 a see').display).toBe('b² − 4ac');
  });
  it('treats x2 from the recogniser as x squared', () => {
    expect(m('x2 + 1').display).toBe('x² + 1');
  });
});

describe('several statements', () => {
  it('joins answers with or / and / therefore', () => {
    const r = m('x equals 2 or x equals minus 4');
    expect(r.display).toBe('x = 2 or x = −4');
    expect(r.spoken).toBe('x equals 2 or x equals minus 4');
    expect(r.latex).toBe('x = 2 \\quad\\text{or}\\quad x = -4');
    expect(m('x minus 2 equals 0 therefore x equals 2').display).toBe('x − 2 = 0 ∴ x = 2');
  });
});

describe('Hindi helpers', () => {
  it('understands barabar, guna and bhag', () => {
    expect(m('x barabar 5').display).toBe('x = 5');
    expect(m('3 guna 4').display).toBe('3 × 4');
    expect(m('8 bhag 2').display).toBe('8 ÷ 2');
  });
});

describe('never loses or invents input', () => {
  it('keeps unknown words as text', () => {
    const r = m('x plus banana');
    expect(r.unknown).toEqual(['banana']);
    expect(r.latex).toBe('x + \\text{banana}');
    expect(r.display).toBe('x + banana');
  });
  it('handles empty and garbage input without throwing', () => {
    expect(m('')).toEqual({ latex: '', display: '', spoken: '', unknown: [] });
    expect(() => m(') ) over over end root ^^^ ==')).not.toThrow();
    expect(() => m('square root of')).not.toThrow();
    expect(() => m('fraction over')).not.toThrow();
    expect(() => m('open bracket open bracket x')).not.toThrow();
  });
});
