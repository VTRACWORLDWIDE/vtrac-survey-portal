import { describe, expect, it } from 'vitest';
import { aggregateQuestion, aggregateQuestions, numericStatistics } from '../src/analytics.js';

const records = [
  { answers: { mode: 'Car', tags: ['A', 'B'], age: '0', comment: 'same' } },
  { answers: { mode: 'Bus', tags: ['A'], age: '-2.5', comment: 'same' } },
  { answers: { mode: 'Car', tags: ['B'], age: '10', comment: 'other' } },
  { answers: { mode: '', tags: [], age: 'bad', comment: '' } },
  { eligible: false, answers: { mode: 'Car', tags: ['A'], age: '99', comment: 'excluded' } }
];

describe('P2A analytics contract', () => {
  it('aggregates complete single-choice data with eligible denominator', () => {
    const result = aggregateQuestion({ id: 'mode', type: 'select' }, records);
    expect(result.totalSubmitted).toBe(5);
    expect(result.eligible).toBe(4);
    expect(result.answered).toBe(3);
    expect(result.frequencies).toEqual([
      { value: 'Car', frequency: 2, percentage: 50 },
      { value: 'Bus', frequency: 1, percentage: 25 }
    ]);
  });

  it('keeps multiple-selection respondent and selection denominators distinct', () => {
    const result = aggregateQuestion({ id: 'tags', type: 'checkbox' }, records);
    expect(result.selectionCount).toBe(4);
    expect(result.respondentSelectionFrequencies[0].percentageBasis).toBe('eligible respondents');
    expect(result.selectionShareFrequencies[0].percentageBasis).toBe('all selections');
  });

  it('preserves zero, negative and decimal numeric values and reports invalid values', () => {
    const result = aggregateQuestion({ id: 'age', type: 'number' }, records);
    expect(result.statistics.valid).toBe(3);
    expect(result.statistics.invalid).toBe(1);
    expect(result.statistics.min).toBe(-2.5);
    expect(result.statistics.mean).toBeCloseTo(2.5);
  });

  it('does not use a displayed top-N list as the percentage denominator', () => {
    const many = Array.from({ length: 2101 }, (_, index) => ({ answers: { city: `City ${index}` } }));
    const result = aggregateQuestion({ id: 'city', type: 'text' }, many, { topN: 20 });
    expect(result.eligible).toBe(2101);
    expect(result.frequencies[0].percentage).toBeCloseTo(0.05);
    expect(result.omittedFrequencyRows).toBe(2081);
  });

  it('supports empty datasets and independent expected statistics', () => {
    expect(aggregateQuestions([{ id: 'x', type: 'select' }], []) [0].missing).toBe(0);
    expect(numericStatistics(['0', '-2.5', '10', 'bad']).standardDeviationMethod).toBe('population');
  });
});
