import crypto from 'node:crypto';

const CATEGORIES = new Set(['required', 'numeric', 'text', 'category', 'duplicate', 'gps', 'datetime', 'crossField']);
const SEVERITIES = new Set(['info', 'warning', 'error', 'critical']);
const OPERATORS = new Set(['gt', 'gte', 'lt', 'lte', 'eq', 'neq']);

const text = (value) => value === null || value === undefined ? '' : String(value);
const present = (value) => Array.isArray(value) ? value.length > 0 : text(value).trim() !== '';
const numeric = (value) => {
  if (!present(value)) return null;
  const number = Number(value);
  return Number.isFinite(number) && text(value).trim() !== '' ? number : null;
};
const values = (value) => Array.isArray(value) ? value.map(text).map((item) => item.trim()).filter(Boolean) : [text(value).trim()].filter(Boolean);
const normalise = (value) => text(value).trim().toLocaleLowerCase();

export function validateRuleConfiguration(rules = [], questions = []) {
  if (!Array.isArray(rules) || rules.length > 100) throw new Error('Rules must be an array of at most 100 entries.');
  const questionIds = new Set(questions.map((question) => String(question.id)));
  return rules.map((rule, index) => {
    if (!rule || typeof rule !== 'object') throw new Error(`Rule ${index + 1} is invalid.`);
    const category = String(rule.category || '');
    if (!CATEGORIES.has(category)) throw new Error(`Rule ${index + 1} has an unsupported category.`);
    const questionIdsForRule = Array.isArray(rule.questionIds) ? rule.questionIds.map(String) : rule.questionId ? [String(rule.questionId)] : [];
    if (!questionIdsForRule.length || questionIdsForRule.some((id) => !questionIds.has(id))) throw new Error(`Rule ${index + 1} references an unavailable question.`);
    const severity = SEVERITIES.has(rule.severity) ? rule.severity : 'warning';
    const parameters = rule.parameters && typeof rule.parameters === 'object' ? { ...rule.parameters } : {};
    if (category === 'crossField') {
      if (questionIdsForRule.length !== 2 || !OPERATORS.has(parameters.operator)) throw new Error(`Rule ${index + 1} requires two questions and a supported operator.`);
    }
    for (const key of ['min', 'max', 'accuracyThreshold', 'minSeconds', 'maxSeconds']) {
      if (parameters[key] !== undefined && (!Number.isFinite(Number(parameters[key])) || Number(parameters[key]) < 0 && key !== 'min' && key !== 'max')) throw new Error(`Rule ${index + 1} has an invalid ${key}.`);
    }
    return {
      id: String(rule.id || `rule-${index + 1}`),
      name: String(rule.name || `${category} validation`).slice(0, 120),
      description: String(rule.description || '').slice(0, 500),
      category,
      questionIds: questionIdsForRule,
      parameters,
      severity,
      enabled: rule.enabled !== false,
      conditional: rule.conditional || null,
      version: String(rule.version || '1').slice(0, 20)
    };
  });
}

function finding(rule, response, questionId, observedValue, expected, explanation, category = rule.category) {
  const reference = `${response.id}:${rule.id}:${questionId || 'response'}`;
  return {
    findingId: crypto.createHash('sha1').update(reference).digest('hex').slice(0, 16),
    projectId: String(response.project_id),
    responseId: String(response.id),
    questionId: questionId ? String(questionId) : null,
    ruleId: rule.id,
    ruleVersion: rule.version,
    observedValue,
    expected,
    category,
    severity: rule.severity,
    explanation,
    suggestedCorrection: null,
    evaluatedAt: new Date().toISOString()
  };
}

function compare(left, operator, right) {
  if (operator === 'gt') return left > right;
  if (operator === 'gte') return left >= right;
  if (operator === 'lt') return left < right;
  if (operator === 'lte') return left <= right;
  if (operator === 'eq') return left === right;
  return left !== right;
}

export function validateResponses({ projectId, questions, responses, rules }) {
  const configuredRules = validateRuleConfiguration(rules, questions).filter((rule) => rule.enabled);
  const questionMap = new Map(questions.map((question) => [String(question.id), question]));
  const findings = [];
  const evaluated = new Set();
  const add = (rule, response, questionId, observed, expected, explanation, category) => {
    evaluated.add(String(response.id));
    findings.push(finding(rule, response, questionId, observed, expected, explanation, category));
  };

  for (const response of responses) {
    for (const rule of configuredRules) {
      const ids = rule.questionIds;
      if (rule.category === 'duplicate') continue;
      if (rule.category === 'crossField') {
        const [firstId, secondId] = ids;
        const first = numeric(response.answers?.[firstId]);
        const second = numeric(response.answers?.[secondId]);
        if (first !== null && second !== null && !compare(first, rule.parameters.operator, second)) add(rule, response, firstId, { first, second }, rule.parameters.operator, `Configured comparison failed: ${first} ${rule.parameters.operator} ${second}.`);
        continue;
      }
      for (const id of ids) {
        const question = questionMap.get(id);
        const value = response.answers?.[id];
        if (rule.category === 'required') {
          if (question?.required && !present(value)) add(rule, response, id, value, 'answered', 'Required response is missing.');
        } else if (rule.category === 'numeric') {
          if (!present(value)) continue;
          const number = numeric(value);
          if (number === null) add(rule, response, id, value, 'valid number', 'Value is not a valid numeric response.');
          else if (rule.parameters.integer === true && !Number.isInteger(number)) add(rule, response, id, number, 'integer', 'Decimal value is not permitted by this rule.');
          else if (rule.parameters.min !== undefined && number < Number(rule.parameters.min)) add(rule, response, id, number, `>= ${rule.parameters.min}`, 'Value is below the configured minimum.');
          else if (rule.parameters.max !== undefined && number > Number(rule.parameters.max)) add(rule, response, id, number, `<= ${rule.parameters.max}`, 'Value exceeds the configured maximum.');
          else if (rule.parameters.positive === true && number <= 0) add(rule, response, id, number, '> 0', 'Value must be positive under this rule.');
          else if (rule.parameters.nonNegative === true && number < 0) add(rule, response, id, number, '>= 0', 'Negative value is not permitted by this rule.');
        } else if (rule.category === 'text') {
          if (!present(value)) continue;
          const raw = Array.isArray(value) ? value.join(', ') : text(value);
          if (raw !== raw.trim()) add(rule, response, id, raw, 'trimmed text', 'Value has leading or trailing whitespace.');
          if (rule.parameters.pattern && !new RegExp(String(rule.parameters.pattern)).test(raw)) add(rule, response, id, raw, rule.parameters.pattern, 'Value does not match the configured format.');
        } else if (rule.category === 'category') {
          if (!present(value)) continue;
          const allowed = Array.isArray(question?.options) ? question.options.map((option) => typeof option === 'object' ? option.value || option.label : option) : [];
          if (allowed.length && values(value).some((item) => !allowed.includes(item))) add(rule, response, id, value, allowed, 'Value is not one of the configured question options.');
        } else if (rule.category === 'gps') {
          const lat = Number(response.latitude); const lon = Number(response.longitude); const accuracy = Number(response.gps_accuracy);
          if (!Number.isFinite(lat) || !Number.isFinite(lon)) add(rule, response, id, { latitude: response.latitude, longitude: response.longitude }, 'valid coordinates', 'GPS reference is missing or invalid.');
          else if (lat < -90 || lat > 90 || lon < -180 || lon > 180) add(rule, response, id, { latitude: lat, longitude: lon }, 'latitude -90..90; longitude -180..180', 'GPS coordinate is outside the valid range.');
          else if (rule.parameters.accuracyThreshold !== undefined && (!Number.isFinite(accuracy) || accuracy > Number(rule.parameters.accuracyThreshold))) add(rule, response, id, { latitude: lat, longitude: lon, accuracy }, `accuracy <= ${rule.parameters.accuracyThreshold}`, 'GPS accuracy is outside the configured threshold.');
        } else if (rule.category === 'datetime') {
          const started = response.survey_started_at ? new Date(response.survey_started_at).getTime() : null;
          const ended = response.survey_ended_at ? new Date(response.survey_ended_at).getTime() : null;
          if (started && ended && ended < started) add(rule, response, id, { started: response.survey_started_at, ended: response.survey_ended_at }, 'ended at or after started at', 'Survey completion precedes survey start.');
          const duration = Number(response.survey_duration_seconds);
          if (Number.isFinite(duration) && rule.parameters.minSeconds !== undefined && duration < Number(rule.parameters.minSeconds)) add(rule, response, id, duration, `duration >= ${rule.parameters.minSeconds}`, 'Interview duration is shorter than configured.');
          if (Number.isFinite(duration) && rule.parameters.maxSeconds !== undefined && duration > Number(rule.parameters.maxSeconds)) add(rule, response, id, duration, `duration <= ${rule.parameters.maxSeconds}`, 'Interview duration is longer than configured.');
        }
      }
    }
  }

  for (const rule of configuredRules.filter((item) => item.category === 'duplicate')) {
    const seen = new Map();
    for (const response of responses) {
      const key = rule.questionIds.map((id) => JSON.stringify(response.answers?.[id] ?? '')).join('|');
      if (!key || key === '|') continue;
      const prior = seen.get(key);
      if (prior) add(rule, response, rule.questionIds[0], { duplicateOf: String(prior.id) }, 'unique configured response fields', `Potential duplicate of response ${prior.id}; identical configured field values were observed.`);
      else seen.set(key, response);
    }
  }

  const bySeverity = {}; const byCategory = {}; const byQuestion = {}; const byEnumerator = new Map(); const responseEnumerator = new Map(responses.map((response) => [String(response.id), response.enumerator_name || '(Unattributed)']));
  for (const response of responses) byEnumerator.set(response.enumerator_name || '(Unattributed)', { enumerator: response.enumerator_name || '(Unattributed)', evaluated: (byEnumerator.get(response.enumerator_name || '(Unattributed)')?.evaluated || 0) + 1, affected: 0, findings: 0, categories: {} });
  for (const item of findings) {
    bySeverity[item.severity] = (bySeverity[item.severity] || 0) + 1;
    byCategory[item.category] = (byCategory[item.category] || 0) + 1;
    const question = item.questionId || '(response)'; byQuestion[question] = (byQuestion[question] || 0) + 1;
    const owner = responseEnumerator.get(item.responseId) || '(Unattributed)';
    const summary = byEnumerator.get(owner) || { enumerator: owner, evaluated: 0, affected: 0, findings: 0, categories: {} };
    summary.findings += 1; summary.categories[item.category] = (summary.categories[item.category] || 0) + 1; byEnumerator.set(owner, summary);
  }
  const affectedByEnumerator = new Map(); findings.forEach((item) => { const key = responseEnumerator.get(item.responseId) || '(Unattributed)'; const set = affectedByEnumerator.get(key) || new Set(); set.add(item.responseId); affectedByEnumerator.set(key, set); });
  for (const [key, summary] of byEnumerator) summary.affected = affectedByEnumerator.get(key)?.size || 0;
  const standardisation = [];
  for (const question of questions.filter((item) => ['text', 'textarea', 'select', 'radio'].includes(item.type))) {
    const counts = new Map();
    for (const response of responses) for (const value of values(response.answers?.[question.id])) { const key = normalise(value); const entry = counts.get(key) || { standard: value.trim(), values: new Map(), count: 0 }; entry.values.set(value.trim(), (entry.values.get(value.trim()) || 0) + 1); entry.count += 1; counts.set(key, entry); }
    for (const entry of counts.values()) if (entry.values.size > 1) { const proposed = [...entry.values.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0]; standardisation.push({ questionId: String(question.id), questionLabel: question.label, originalValues: [...entry.values.entries()].map(([value, count]) => ({ value, count })), proposedStandard: proposed, affectedResponses: entry.count, reason: 'case/whitespace-normalised equivalent values', similarity: 'normalised exact match' }); }
  }
  return { rules: configuredRules, findings, responsesEvaluated: responses.length, distinctResponsesWithFindings: evaluated.size, totalIssueOccurrences: findings.length, responsesWithoutFindings: Math.max(responses.length - evaluated.size, 0), unsupportedRules: [], bySeverity, byCategory, byQuestion, enumeratorSummary: [...byEnumerator.values()].map((item) => ({ ...item, affectedRate: item.evaluated ? Number(((item.affected / item.evaluated) * 100).toFixed(2)) : 0 })), standardisation };
}

export function defaultQualityRules(questions) {
  return questions.filter((question) => question.required).map((question, index) => ({ id: `required-${question.id}`, name: `Required: ${question.label}`, category: 'required', questionId: String(question.id), severity: 'warning', enabled: true, version: '1', parameters: {}, description: 'Checks required responses without changing source data.' }));
}
