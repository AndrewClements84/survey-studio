import { z } from 'zod';

const id = z.string().regex(/^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/, 'Use a letter followed by letters, numbers, hyphens or underscores.').refine(v => !['constructor', 'prototype', '__proto__'].includes(v), 'Reserved identifier.');
const text = z.string().max(10000);
const hex = z.string().regex(/^#[\da-fA-F]{6}$/, 'Use a six-digit hex colour.');
const path = z.string().max(200).regex(/^[a-zA-Z][a-zA-Z0-9_-]*(?:\.[a-zA-Z0-9_-]+)*$/, 'Use a key such as plan or flags.member.').refine(v => v.split('.').every(k => !['constructor','prototype','__proto__'].includes(k)), 'Reserved context path.');
export type Scalar = string | number | boolean | null;
export type Answer = Scalar | string[];
export type Answers = Record<string, Answer>;
export type Context = Record<string, unknown>;
export type Condition =
  | { source: 'answer' | 'context'; key: string; operator: 'equals' | 'notEquals' | 'contains' | 'exists'; value?: Scalar }
  | { all: Condition[] }
  | { any: Condition[] }
  | { not: Condition };
const scalar = z.union([z.string().max(10000), z.number().finite(), z.boolean(), z.null()]);
export const conditionSchema: z.ZodType<Condition> = z.lazy(() => z.union([
  z.object({ source: z.enum(['answer','context']), key: path, operator: z.enum(['equals','notEquals','contains','exists']), value: scalar.optional() }).strict().superRefine((c, ctx) => { if (c.operator !== 'exists' && c.value === undefined) ctx.addIssue({ code: 'custom', path:['value'], message: 'A comparison value is required.' }); }),
  z.object({ all: z.array(conditionSchema).min(1).max(20) }).strict(),
  z.object({ any: z.array(conditionSchema).min(1).max(20) }).strict(),
  z.object({ not: conditionSchema }).strict(),
]));
export const themeSchema = z.object({
  primary: hex, background: hex, surface: hex, text: hex, muted: hex,
  border: hex, onPrimary: hex, selected: hex, error: hex, focus: hex,
  radius: z.number().min(0).max(32),
  motion: z.enum(['fade','slide','none']),
  swatches: z.array(z.object({ name: z.string().min(1).max(40), value: hex })).max(24),
});
export type Theme = z.infer<typeof themeSchema>;
const screen = z.object({ title: text.min(1), description: text, button: z.string().min(1).max(100) });
export const questionSchema = z.object({
  id, type: z.enum(['text','textarea','radio','select','checkbox','rating']),
  title: text.min(1), description: text, required: z.boolean(),
  placeholder: z.string().max(200).optional(),
  options: z.array(z.object({ value: z.string().min(1).max(200), label: z.string().min(1).max(500) })).max(100).optional(),
  visibleWhen: conditionSchema.optional(),
  colours: z.object({ primary: hex.optional(), surface: hex.optional(), text: hex.optional() }).optional(),
}).superRefine((q, ctx) => {
  if (['radio','select','checkbox'].includes(q.type) && !q.options?.length) ctx.addIssue({ code: 'custom', path:['options'], message: 'Add at least one answer option.' });
  const seen = new Set<string>();
  q.options?.forEach((o, i) => { if (seen.has(o.value)) ctx.addIssue({ code:'custom', path:['options',i,'value'], message:'Option values must be unique.' }); seen.add(o.value); });
});
export type Question = z.infer<typeof questionSchema>;
export const templateSchema = z.object({
  schemaVersion: z.literal(1), id, title: z.string().min(1).max(200),
  welcome: screen, ending: screen, theme: themeSchema,
  panels: z.array(z.object({
    id, title: z.string().min(1).max(200), description: text,
    questionsPerPage: z.number().int().min(1).max(20),
    visibleWhen: conditionSchema.optional(),
    questions: z.array(questionSchema).min(1).max(100),
    branches: z.array(z.object({ when: conditionSchema, target: id })).max(20).optional(),
  })).min(1).max(50),
}).superRefine((t, ctx) => {
  const ids = new Set<string>();
  const questions = new Map<string, { panel: number; position: number }>();
  t.panels.forEach((p, pi) => {
    if (ids.has(p.id)) ctx.addIssue({ code:'custom', path:['panels',pi,'id'], message: `Duplicate identifier: ${p.id}` });
    ids.add(p.id);
    p.questions.forEach((q, qi) => {
      if (ids.has(q.id)) ctx.addIssue({ code:'custom', path:['panels',pi,'questions',qi,'id'], message: `Duplicate identifier: ${q.id}` });
      ids.add(q.id); questions.set(q.id, { panel: pi, position: qi });
    });
  });
  function references(c: Condition | undefined, panel: number, position: number, location: (string|number)[]) {
    if (!c) return;
    if ('all' in c) return c.all.forEach((child,i) => references(child, panel, position, [...location,'all',i]));
    if ('any' in c) return c.any.forEach((child,i) => references(child, panel, position, [...location,'any',i]));
    if ('not' in c) return references(c.not, panel, position, [...location,'not']);
    if (c.source === 'answer') {
      const q = questions.get(c.key);
      if (!q || q.panel > panel || (q.panel === panel && q.position >= position)) ctx.addIssue({ code:'custom', path:[...location,'key'], message: `Answer condition must reference an earlier question: ${c.key}` });
    }
  }
  t.panels.forEach((p, pi) => {
    references(p.visibleWhen, pi, -1, ['panels',pi,'visibleWhen']);
    p.questions.forEach((q, qi) => references(q.visibleWhen, pi, qi, ['panels',pi,'questions',qi,'visibleWhen']));
    p.branches?.forEach((b, bi) => {
      references(b.when, pi, Infinity, ['panels',pi,'branches',bi,'when']);
      if (t.panels.findIndex(target => target.id === b.target) <= pi) ctx.addIssue({ code:'custom', path:['panels',pi,'branches',bi,'target'], message:'Branches must target a later, existing panel.' });
    });
  });
});
export type SurveyTemplate = z.infer<typeof templateSchema>;

/** Bound input size and nesting before recursive schema parsing. */
export function parseTemplate(input: unknown): SurveyTemplate {
  const value = typeof input === 'string' ? (() => {
    if (input.length > 1_000_000) throw new Error('Template exceeds the 1 MB limit.');
    return JSON.parse(input) as unknown;
  })() : input;
  let count = 0;
  const seen = new WeakSet<object>();
  function inspect(v: unknown, depth: number) {
    if (++count > 30000 || depth > 30) throw new Error('Template is too large or deeply nested.');
    if (v && typeof v === 'object') {
      if (seen.has(v)) throw new Error('Template must not contain circular or shared object references.');
      seen.add(v);
      Object.entries(v).forEach(([k, child]) => {
        if (['__proto__','prototype','constructor'].includes(k)) throw new Error('Reserved object key.');
        inspect(child, depth + 1);
      });
    }
  }
  inspect(value, 0);
  return templateSchema.parse(value);
}
