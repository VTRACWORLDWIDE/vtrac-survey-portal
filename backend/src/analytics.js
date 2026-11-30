const CATEGORY_TYPES = new Set(['select', 'radio', 'text', 'date', 'time', 'rating', 'matrix']);

export function cleanAnswer(value) {
  if (value === null || value === undefined) return '';
  if (Array.isArray(value)) return value.map(cleanAnswer).filter(Boolean);
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value).trim();
}

export function isAnswered(value) {
  const cleaned = cleanAnswer(value);
  return Array.isArray(cleaned) ? cleaned.length > 0 : cleaned !== '';
}

export function percent(numerator, denominator) {
  return denominator ? Number(((numerator / denominator) * 100).toFixed(2)) : 0;
}

export function numericStatistics(values) {
  const parsed = values.map((value) => Number(value)).filter(Number.isFinite);
  const sorted = [...parsed].sort((a, b) => a - b);
  if (!parsed.length) return { valid: 0, invalid: values.length, min: null, max: null, mean: null, median: null, mode: null, stdDev: null, quartiles: { p25: null, p75: null } };
  const mean = parsed.reduce((sum, value) => sum + value, 0) / parsed.length;
  const median = sorted.length % 2 ? sorted[Math.floor(sorted.length / 2)] : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2;
  const counts = new Map(parsed.map((value) => [value, 0]));
  parsed.forEach((value) => counts.set(value, counts.get(value) + 1));
  const mode = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0] ?? null;
  const variance = parsed.reduce((sum, value) => sum + ((value - mean) ** 2), 0) / parsed.length;
  const percentile = (ratio) => sorted.length === 1 ? sorted[0] : sorted[(sorted.length - 1) * ratio];
  return { valid: parsed.length, invalid: values.length - parsed.length, min: sorted[0], max: sorted.at(-1), mean, median, mode, stdDev: Math.sqrt(variance), quartiles: { p25: percentile(.25), p75: percentile(.75) }, standardDeviationMethod: 'population' };
}

function frequencyRows(values, denominator, topN = 20) {
  const counts = new Map();
  values.forEach((value) => counts.set(value, (counts.get(value) || 0) + 1));
  const all = [...counts.entries()].map(([value, frequency]) => ({ value, frequency, percentage: percent(frequency, denominator) })).sort((a, b) => b.frequency - a.frequency || a.value.localeCompare(b.value));
  return { rows: all.slice(0, topN), completeCount: all.length, omittedCount: Math.max(all.length - topN, 0), totalFrequency: values.length };
}

export function aggregateQuestion(question, records, { topN = 20 } = {}) {
  const totalSubmitted = records.length;
  const eligibleRecords = records.filter((record) => record.eligible !== false);
  const eligible = eligibleRecords.length;
  const rawValues = eligibleRecords.map((record) => record.answers?.[question.id]);
  const answeredValues = rawValues.filter(isAnswered);
  const base = { questionId: question.id, type: question.type, totalSubmitted, eligible, answered: answeredValues.length, missing: Math.max(eligible - answeredValues.length, 0), invalid: 0, denominator: 'eligible respondents', topN, complete: true };

  if (question.type === 'number') return { ...base, statistics: numericStatistics(answeredValues.map(cleanAnswer)), invalid: numericStatistics(answeredValues.map(cleanAnswer)).invalid };
  if (question.type === 'textarea') {
    const frequencies = frequencyRows(answeredValues.map(cleanAnswer).filter(Boolean), answeredValues.length, topN);
    return { ...base, distinct: frequencies.completeCount, frequencies: frequencies.rows, omittedFrequencyRows: frequencies.omittedCount, analyticalTreatment: 'coverage and exact repeated-response frequency; no thematic classification' };
  }
  if (question.type === 'multiple' || question.type === 'checkbox') {
    const selections = answeredValues.flatMap((value) => Array.isArray(value) ? value.map(cleanAnswer) : [cleanAnswer(value)]).filter(Boolean);
    const respondentRows = frequencyRows(answeredValues.map((value) => JSON.stringify(value)), answeredValues.length, topN);
    const selectionRows = frequencyRows(selections, answeredValues.length, topN);
    return { ...base, selectionCount: selections.length, respondentSelectionFrequencies: selectionRows.rows.map((row) => ({ ...row, percentageBasis: 'eligible respondents' })), selectionShareFrequencies: frequencyRows(selections, selections.length, topN).rows.map((row) => ({ ...row, percentageBasis: 'all selections' })), duplicateSelectionHandling: 'preserved as submitted', omittedFrequencyRows: selectionRows.omittedCount, respondentValueRows: respondentRows.rows };
  }
  if (CATEGORY_TYPES.has(question.type)) {
    const values = answeredValues.map(cleanAnswer).filter(Boolean);
    const frequencies = frequencyRows(values, eligible, topN);
    return { ...base, frequencies: frequencies.rows, omittedFrequencyRows: frequencies.omittedCount, distinct: frequencies.completeCount, percentageBasis: 'eligible respondents' };
  }
  return { ...base, analyticalTreatment: 'unsupported question type; coverage only' };
}

export function aggregateQuestions(questions, records, options) {
  return questions.map((question) => aggregateQuestion(question, records, options));
}
