import { describe, expect, it } from 'vitest';
import { defaultQualityRules, validateResponses, validateRuleConfiguration } from '../src/dataQuality.js';

const questions = [
  { id: '1', label: 'Age', type: 'number', required: true, options: [] },
  { id: '2', label: 'City', type: 'select', required: false, options: ['Bengaluru', 'Mysuru'] },
  { id: '3', label: 'Tags', type: 'checkbox', required: false, options: ['Car', 'Bus'] }
];

const responses = [
  { id: 1, project_id: 9, enumerator_name: 'A', location: 'North', answers: { 1: '0', 2: ' Bengaluru ', 3: ['Car'] }, latitude: 13, longitude: 77, gps_accuracy: 5 },
  { id: 2, project_id: 9, enumerator_name: 'A', location: 'North', answers: { 1: '-2.5', 2: 'Bengaluru', 3: ['Car'] }, latitude: 91, longitude: 77, gps_accuracy: 5 },
  { id: 3, project_id: 9, enumerator_name: 'B', location: 'South', answers: { 1: 'bad', 2: 'Unknown', 3: ['Bus'] }, latitude: null, longitude: null, gps_accuracy: null },
  { id: 4, project_id: 9, enumerator_name: 'B', location: 'South', answers: { 1: '' }, latitude: 12, longitude: 77, gps_accuracy: 100 }
];

describe('P3B.1 read-only data quality engine', () => {
  it('validates rule configuration without executable expressions', () => {
    expect(() => validateRuleConfiguration([{ category: 'madeUp', questionId: '1' }], questions)).toThrow();
    expect(() => validateRuleConfiguration([{ category: 'crossField', questionIds: ['1', '2'], parameters: { operator: 'DROP TABLE' } }], questions)).toThrow();
  });

  it('distinguishes required, optional and invalid values', () => {
    const result = validateResponses({ projectId: '9', questions, responses, rules: [
      ...defaultQualityRules(questions),
      { id: 'numeric-age', category: 'numeric', questionId: '1', parameters: { min: 0 }, severity: 'error' },
      { id: 'category-city', category: 'category', questionId: '2', severity: 'warning' },
      { id: 'gps', category: 'gps', questionId: '2', parameters: { accuracyThreshold: 50 }, severity: 'warning' }
    ] });
    expect(result.responsesEvaluated).toBe(4);
    expect(result.distinctResponsesWithFindings).toBe(3);
    expect(result.findings.some((item) => item.explanation.includes('Required response'))).toBe(true);
    expect(result.findings.some((item) => item.explanation.includes('valid numeric'))).toBe(true);
    expect(result.findings.some((item) => item.explanation.includes('outside the valid range'))).toBe(true);
    expect(responses[0].answers[1]).toBe('0');
  });

  it('flags potential duplicates without deleting or merging responses', () => {
    const result = validateResponses({ projectId: '9', questions, responses, rules: [{ id: 'duplicate', category: 'duplicate', questionIds: ['3'], severity: 'warning' }] });
    expect(result.findings.some((item) => item.category === 'duplicate')).toBe(true);
    expect(responses).toHaveLength(4);
  });

  it('bounds retained finding detail while preserving exact totals', () => {
    const repeated = Array.from({ length: 20 }, (_, index) => ({ id: index + 10, project_id: 9, enumerator_name: 'A', answers: { 1: 'bad' } }));
    const result = validateResponses({ projectId: '9', questions, responses: repeated, maxFindings: 3, rules: [{ id: 'numeric-age', category: 'numeric', questionId: '1', severity: 'error' }] });
    expect(result.findings).toHaveLength(3);
    expect(result.totalIssueOccurrences).toBe(20);
    expect(result.findingsTruncated).toBe(true);
    expect(result.distinctResponsesWithFindings).toBe(20);
  });
});
