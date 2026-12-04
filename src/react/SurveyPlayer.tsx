import { useEffect, useId, useMemo, useRef, useState, type CSSProperties } from 'react';
import { createSubmission, getFlow, questionError, type Submission } from '../core/engine';
import { themeVariables } from '../core/theme';
import type { Answer, Answers, Context, Question, SurveyTemplate } from '../core/schema';

export interface SurveyPlayerProps {
  template: SurveyTemplate;
  context?: Context;
  initialAnswers?: Answers;
  onChange?: (answers: Answers) => void;
  onComplete?: (submission: Submission) => void | Promise<void>;
  className?: string;
}
const emptyContext: Context = {};

export function SurveyPlayer({ template, context = emptyContext, initialAnswers = {}, onChange, onComplete, className = '' }: SurveyPlayerProps) {
  const [raw, setRaw] = useState<Answers>(initialAnswers);
  const [stage, setStage] = useState<'welcome'|'questions'|'ending'>('welcome');
  const [pageId, setPageId] = useState('');
  const [errors, setErrors] = useState<Record<string,string>>({});
  const [pending, setPending] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const heading = useRef<HTMLHeadingElement>(null);
  const shell = useRef<HTMLDivElement>(null);
  const flow = useMemo(() => getFlow(template, raw, context), [template, raw, context]);
  const index = Math.max(0, flow.pages.findIndex(p => p.id === pageId));
  const page = flow.pages[index];
  const callback = useRef(onChange);
  callback.current = onChange;
  const answerJSON = JSON.stringify(flow.answers);
  useEffect(() => { callback.current?.(JSON.parse(answerJSON) as Answers); }, [answerJSON]);
  // Prune immediately when context or conditions hide questions, so old answers cannot reappear.
  useEffect(() => { if (JSON.stringify(raw) !== answerJSON) setRaw(JSON.parse(answerJSON) as Answers); }, [answerJSON, raw]);
  const previousStage = useRef(`${stage}:${page?.id ?? ''}`);
  useEffect(() => {
    const current = `${stage}:${page?.id ?? ''}`;
    if (previousStage.current !== current) heading.current?.focus();
    previousStage.current = current;
  }, [stage, page?.id]);

  async function finish() {
    setSubmitError(''); setPending(true);
    try {
      const submission = createSubmission(template, flow.answers, context);
      await onComplete?.(submission);
      setStage('ending');
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Your response could not be submitted. Please try again.');
    } finally { setPending(false); }
  }
  function advance() {
    const nextErrors: Record<string,string> = {};
    page?.questions.forEach(q => { const message = questionError(q, flow.answers[q.id]); if (message) nextErrors[q.id] = message; });
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) {
      requestAnimationFrame(() => shell.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    if (index < flow.pages.length - 1) setPageId(flow.pages[index+1].id);
    else void finish();
  }
  function restart() { setRaw({}); setErrors({}); setPageId(''); setSubmitError(''); setStage('welcome'); }
  const screen = stage === 'welcome' ? template.welcome : template.ending;
  const progress = stage === 'ending' ? 100 : stage === 'welcome' ? 0 : Math.round((index + 1) / Math.max(flow.pages.length, 1) * 100);
  return <div ref={shell} className={`ss-player ${className}`} style={themeVariables(template.theme) as CSSProperties} data-motion={template.theme.motion}>
    <div className="ss-player-top"><span className="ss-eyebrow">{template.title}</span><span className="ss-player-count">{stage === 'questions' ? `${index + 1} / ${Math.max(1, flow.pages.length)}` : stage === 'ending' ? 'Complete' : 'A little conversation'}</span></div>
    <div className="ss-progress" role="progressbar" aria-label="Survey progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}><div style={{ width: `${progress}%` }}/></div>
    <div className="ss-stage" key={`${stage}:${page?.id ?? ''}`}>
      {stage !== 'questions' ? <div className="ss-screen">
        <div className={`ss-screen-symbol ${stage === 'ending' ? 'ss-success' : ''}`} aria-hidden="true">{stage === 'ending' ? '✓' : '✳'}</div>
        <span className="ss-eyebrow">{stage === 'welcome' ? 'YOUR PERSPECTIVE MATTERS' : 'THAT’S A WRAP'}</span>
        <h2 ref={heading} tabIndex={-1}>{screen.title}</h2><p>{screen.description}</p>
        <button className="ss-primary" disabled={pending} onClick={stage === 'ending' ? restart : () => { if (flow.pages.length) { setPageId(flow.pages[0].id); setStage('questions'); } else void finish(); }}>{pending ? 'Submitting…' : screen.button}</button>
        <span className="ss-screen-note">{stage === 'welcome' ? 'Take your time. We’re listening.' : 'Thanks for making this a little better.'}</span>
      </div> : <>
        <header className="ss-panel-heading"><span className="ss-eyebrow">LET’S GET TO KNOW YOU</span><h2 ref={heading} tabIndex={-1}>{page?.title ?? 'Ready to finish'}</h2><p>{page?.description ?? 'There are no more questions for you.'}</p></header>
        <div className="ss-questions">{page?.questions.map(q => <QuestionField key={q.id} question={q} value={flow.answers[q.id]} error={errors[q.id]} disabled={pending} onChange={value => {
          setRaw(current => getFlow(template, { ...current, [q.id]: value }, context).answers);
          setErrors(current => { const next = { ...current }; delete next[q.id]; return next; });
          setSubmitError('');
        }}/>)}</div>
        <div className="ss-player-actions"><button className="ss-quiet" disabled={pending} onClick={() => { setErrors({}); setSubmitError(''); if (index > 0) setPageId(flow.pages[index-1].id); else setStage('welcome'); }}>Back</button><button className="ss-primary" disabled={pending} onClick={advance}>{pending ? 'Submitting…' : index === flow.pages.length - 1 ? 'Finish survey' : 'Continue'}</button></div>
      </>}
    </div>
    {submitError && <p className="ss-error ss-submit-error" role="alert">{submitError}</p>}
    <footer className="ss-player-footer"><span className="ss-mini-mark" aria-hidden="true">▥</span> Made with Survey Studio</footer>
  </div>;
}

export function QuestionField({ question: q, value, error, disabled, onChange }: { question: Question; value?: Answer; error?: string; disabled: boolean; onChange: (value: Answer) => void }) {
  const uid = useId();
  const titleId = `${uid}-title`, helpId = `${uid}-help`, errorId = `${uid}-error`;
  const describedBy = [q.description && helpId, error && errorId].filter(Boolean).join(' ') || undefined;
  const common = { disabled, 'aria-invalid': !!error as boolean, 'aria-describedby': describedBy, 'aria-labelledby': titleId };
  const style = q.colours ? Object.fromEntries(Object.entries(q.colours).map(([key,v]) => [`--ss-${key}`,v])) as CSSProperties : undefined;
  return <fieldset className="ss-question" style={style} disabled={disabled}>
    <legend id={titleId}>{q.title}{q.required && <span className="ss-required" aria-label="required"> *</span>}</legend>
    {q.description && <p className="ss-question-help" id={helpId}>{q.description}</p>}
    {(q.type === 'text' || q.type === 'textarea') && (q.type === 'text' ? <input {...common} className="ss-input" maxLength={10000} placeholder={q.placeholder ?? 'Your answer…'} value={typeof value === 'string' ? value : ''} onChange={e => onChange(e.target.value)}/> : <textarea {...common} className="ss-input" rows={4} maxLength={10000} placeholder={q.placeholder ?? 'Tell us a little more…'} value={typeof value === 'string' ? value : ''} onChange={e => onChange(e.target.value)}/>)}
    {q.type === 'select' && <select {...common} className="ss-input" value={typeof value === 'string' ? value : ''} onChange={e => onChange(e.target.value)}><option value="">Choose an option</option>{q.options?.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</select>}
    {(q.type === 'radio' || q.type === 'checkbox') && <div className="ss-options">{q.options?.map((o,i) => {
      const checked = q.type === 'radio' ? value === o.value : Array.isArray(value) && value.includes(o.value);
      return <label className={`ss-option ${checked ? 'is-selected' : ''}`} key={o.value}><input {...common} name={uid} type={q.type === 'radio' ? 'radio' : 'checkbox'} aria-labelledby={undefined} aria-label={o.label} checked={checked} onChange={() => onChange(q.type === 'radio' ? o.value : checked ? (value as string[]).filter(v => v !== o.value) : [...(Array.isArray(value) ? value : []),o.value])}/><span>{o.label}</span><span className="ss-option-key" aria-hidden="true">{String.fromCharCode(65+i)}</span></label>;
    })}</div>}
    {q.type === 'rating' && <div className="ss-rating" role="radiogroup" aria-labelledby={titleId}>{[1,2,3,4,5].map(n => <label className={value === n ? 'is-selected' : ''} key={n}><input {...common} type="radio" name={uid} aria-labelledby={undefined} aria-label={`${n} out of 5`} checked={value === n} onChange={() => onChange(n)}/><span aria-hidden="true">{n}</span></label>)}</div>}
    {error && <p className="ss-error" id={errorId} role="alert">{error}</p>}
  </fieldset>;
}
