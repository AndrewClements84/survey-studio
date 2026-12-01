import type { Answer, Answers, Condition, Context, Question, SurveyTemplate } from './schema';

export function matches(c: Condition | undefined, answers: Answers, context: Context): boolean {
  if (!c) return true;
  if ('all' in c) return c.all.every(v => matches(v, answers, context));
  if ('any' in c) return c.any.some(v => matches(v, answers, context));
  if ('not' in c) return !matches(c.not, answers, context);
  const actual = c.source === 'answer' ? (Object.hasOwn(answers, c.key) ? answers[c.key] : undefined) : c.key.split('.').reduce<unknown>((v, key) => v && typeof v === 'object' && Object.hasOwn(v, key) ? (v as Context)[key] : undefined, context);
  if (c.operator === 'exists') return actual !== undefined && actual !== null && actual !== '' && (!Array.isArray(actual) || actual.length > 0);
  if (actual === undefined) return false;
  if (c.operator === 'equals') return actual === c.value;
  if (c.operator === 'notEquals') return actual !== c.value;
  return Array.isArray(actual) ? actual.includes(c.value) : typeof actual === 'string' && typeof c.value === 'string' && actual.includes(c.value);
}

export type SurveyPage = { id: string; panelId: string; panelIndex: number; title: string; description: string; questions: Question[] };
/** One forward pass removes stale answers before evaluating downstream conditions. */
export function getFlow(template: SurveyTemplate, raw: Answers, context: Context = {}): { pages: SurveyPage[]; answers: Answers } {
  const answers: Answers = {};
  const pages: SurveyPage[] = [];
  for (let pi = 0; pi < template.panels.length; pi++) {
    const panel = template.panels[pi];
    if (!matches(panel.visibleWhen, answers, context)) continue;
    const visible: Question[] = [];
    for (const q of panel.questions) {
      if (!matches(q.visibleWhen, answers, context)) continue;
      visible.push(q);
      if (Object.hasOwn(raw, q.id) && isValidAnswer(q, raw[q.id])) answers[q.id] = raw[q.id];
    }
    for (let start = 0; start < visible.length; start += panel.questionsPerPage) pages.push({
      id: `${panel.id}:${visible[start].id}`, panelId: panel.id, panelIndex: pi,
      title: panel.title, description: panel.description,
      questions: visible.slice(start, start + panel.questionsPerPage),
    });
    const branch = panel.branches?.find(b => matches(b.when, answers, context));
    if (branch) {
      const targetIndex = template.panels.findIndex(p => p.id === branch.target);
      if (targetIndex > pi) pi = targetIndex - 1;
    }
  }
  return { pages, answers };
}

export function isValidAnswer(q: Question, value: Answer): boolean {
  switch (q.type) {
    case 'checkbox': return Array.isArray(value) && new Set(value).size === value.length && value.every(v => q.options?.some(o => o.value === v));
    case 'radio': case 'select': return typeof value === 'string' && (value === '' || !!q.options?.some(o => o.value === value));
    case 'rating': return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 5;
    default: return typeof value === 'string' && value.length <= 10000;
  }
}
export function questionError(q: Question, value: Answer | undefined): string | undefined {
  const empty = value === undefined || value === null || (typeof value === 'string' && !value.trim()) || (Array.isArray(value) && !value.length);
  if (q.required && empty) return 'Please answer this question to continue.';
  if (!empty && !isValidAnswer(q, value!)) return 'Please enter a valid answer.';
}

export type Submission = { schemaVersion: 1; surveyId: string; answers: Answers; completedAt: string };
export function createSubmission(template: SurveyTemplate, answers: Answers, context: Context = {}): Submission {
  const flow = getFlow(template, answers, context);
  const invalid = flow.pages.flatMap(p => p.questions).find(q => questionError(q, flow.answers[q.id]));
  if (invalid) throw new Error(`Missing or invalid answer: ${invalid.id}`);
  return { schemaVersion: 1, surveyId: template.id, answers: flow.answers, completedAt: new Date().toISOString() };
}
