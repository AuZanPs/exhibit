import { describe, expect, it } from 'vitest';
import { guessMapping, guessResponseType, normalizeForMatch, parseCsv, planFor, toCsv } from '../src';

describe('csv', () => {
  it('round-trips quotes, commas and newlines', () => {
    const rows = [['Section', 'Question'], ['Access', 'Do you use "SSO", MFA,\nand reviews?']];
    expect(parseCsv(toCsv(rows))).toEqual(rows);
  });
  it('neutralises formula injection on export', () => {
    expect(toCsv([['=HYPERLINK("x")']])).toBe(`"'=HYPERLINK(""x"")"`);
  });
});

describe('questionnaire import', () => {
  it('guesses common column names', () => {
    expect(guessMapping(['ID', 'Domain', 'Question Text', 'Yes/No', 'Vendor Response'])).toEqual({
      question: 'Question Text',
      section: 'Domain',
      yesNo: 'Yes/No',
      answer: 'Vendor Response',
      notes: null,
    });
  });
  it('detects yes/no questions', () => {
    expect(guessResponseType('Do you encrypt data at rest?')).toBe('yes_no');
    expect(guessResponseType('Describe your incident response process.')).toBe('text');
  });
});

describe('text', () => {
  it('normalises quotes and spacing for citation checks', () => {
    expect(normalizeForMatch('We use “TLS 1.2”  —  always')).toBe('we use "tls 1.2" - always');
  });
  it('falls back to the free plan', () => {
    expect(planFor('nope').id).toBe('free');
  });
});
