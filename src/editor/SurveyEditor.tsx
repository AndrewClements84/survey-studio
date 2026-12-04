import { forwardRef, useEffect, useId, useImperativeHandle, useMemo, useRef, useState, type CSSProperties } from 'react';
import { SurveyPlayer } from '../react/SurveyPlayer';
import { contrastRatio, defaultTheme } from '../core/theme';
import { parseTemplate, type Condition, type Context, type Question, type Scalar, type SurveyTemplate, type Theme } from '../core/schema';
import type { Submission } from '../core/engine';
import { describeTemplatePath, getTemplateIssues, type TemplateIssue, type TemplatePath } from '../core/validation';
import { useTemplateHistory } from './history';
import { resolveSelection, SurveyDesignPreview, type EditorSelection } from './SurveyDesignPreview';
import { Field, FieldErrors, useFieldValidation, ValidationScope } from './ValidationFields';

type Selection = EditorSelection;
export interface SurveyEditorHandle { undo:()=>void; redo:()=>void; focusValidation:()=>void }
export interface SurveyEditorProps {
  value: SurveyTemplate;
  onChange: (template: SurveyTemplate) => void;
  context?: Context;
  onComplete?: (submission: Submission) => void | Promise<void>;
}
const typeNames: Record<Question['type'],string> = { text:'Short answer', textarea:'Long answer', radio:'Multiple choice', checkbox:'Checkboxes', select:'Dropdown', rating:'Rating' };
function newId(prefix: string) { return `${prefix}-${crypto.randomUUID().slice(0,8)}`; }

export const SurveyEditor = forwardRef<SurveyEditorHandle,SurveyEditorProps>(function SurveyEditor({ value, onChange, context = {}, onComplete }, ref) {
  const [storedSelection, setSelection] = useState<Selection>({kind:'welcome'});
  const selection = resolveSelection(value,storedSelection);
  const [tab, setTab] = useState<'content'|'theme'|'logic'>('content');
  const [previewMode, setPreviewMode] = useState<'desktop'|'mobile'>('desktop');
  const [restart, setRestart] = useState(0);
  const [paletteName, setPaletteName] = useState('My colour');
  const [paletteColour, setPaletteColour] = useState('#6554d9');
  const [previewInteraction, setPreviewInteraction] = useState<'design'|'test'>('design');
  const [showIssues, setShowIssues] = useState(false);
  const [focusRequest, setFocusRequest] = useState<{path:TemplatePath}|null>(null);
  const root = useRef<HTMLDivElement>(null);
  const action = useRef<{label:string;group?:string}>({label:'Edit template'});
  const history = useTemplateHistory(value,onChange);
  const issues = useMemo(() => getTemplateIssues(value),[value]);
  const editorId = useId();
  const panel = 'id' in selection ? value.panels.find(p => p.id === selection.id || p.questions.some(q => q.id === selection.id)) : undefined;
  const question = selection.kind === 'question' ? panel?.questions.find(q => q.id === selection.id) : undefined;
  const isScreen = selection.kind === 'welcome' || selection.kind === 'ending';
  const screen = isScreen ? value[selection.kind as 'welcome'|'ending'] : undefined;
  const panelIndex = panel ? value.panels.indexOf(panel) : -1;
  const questionIndex = question ? panel!.questions.indexOf(question) : -1;
  const prefix:TemplatePath = question ? ['panels',panelIndex,'questions',questionIndex] : panel ? ['panels',panelIndex] : [selection.kind];
  function change(fn: (draft: SurveyTemplate) => void) { const draft = structuredClone(value); fn(draft); history.commit(draft,action.current); }
  function changeQuestion(fn: (q: Question) => void) { if (!question || !panel) return; change(d => fn(d.panels.find(p => p.id === panel.id)!.questions.find(q => q.id === question.id)!)); }
  function choose(s: Selection) { history.breakGroup(); setSelection(s); setTab('content'); setPreviewInteraction('design'); }
  function inspectFromPreview(s:Selection) {
    choose(s);
    if (!('id' in s)) setFocusRequest({path:[s.kind,'title']});
    else {
      const pi = value.panels.findIndex(p => p.id === s.id || p.questions.some(q => q.id === s.id));
      const qi = pi >= 0 ? value.panels[pi].questions.findIndex(q => q.id === s.id) : -1;
      setFocusRequest({path:s.kind === 'question' ? ['panels',pi,'questions',qi,'title'] : ['panels',pi,'title']});
    }
  }
  function focusIssue(issue:TemplateIssue) {
    const path = issue.path;
    if (path[0] === 'panels' && typeof path[1] === 'number' && value.panels[path[1]]) {
      const p = value.panels[path[1]];
      const q = path[2] === 'questions' && typeof path[3] === 'number' ? p.questions[path[3]] : undefined;
      choose(q ? {kind:'question',id:q.id} : {kind:'panel',id:p.id});
    } else if (path[0] !== 'theme') choose({kind:path[0] === 'ending' ? 'ending' : 'welcome'});
    setTab(path[0] === 'theme' || path.includes('colours') ? 'theme' : path.includes('visibleWhen') || path.includes('branches') ? 'logic' : 'content');
    setShowIssues(true); setFocusRequest({path});
  }
  useImperativeHandle(ref,() => ({undo:history.undo,redo:history.redo,focusValidation:() => { if(issues[0]) focusIssue(issues[0]); }}));
  useEffect(() => {
    if (!focusRequest) return;
    const controls = [...(root.current?.querySelectorAll<HTMLElement>('[data-field-path]') ?? [])];
    const target = controls.find(el => el.dataset.fieldPath === JSON.stringify(focusRequest.path) && el.matches('input,textarea,select'))
      ?? controls.filter(el => { const path = JSON.parse(el.dataset.fieldPath ?? '[]') as TemplatePath; return path.length && path.every((segment,i) => segment === focusRequest.path[i]); }).sort((a,b) => (b.dataset.fieldPath?.length ?? 0)-(a.dataset.fieldPath?.length ?? 0))[0];
    const focusable = target?.matches('input,textarea,select,button') ? target : target?.querySelector<HTMLElement>('input,textarea,select,button') ?? target;
    focusable?.focus(); focusable?.scrollIntoView?.({block:'nearest'});
  },[focusRequest]);
  function moved(direction: -1|1): SurveyTemplate | undefined {
    if (!panel) return;
    const draft = structuredClone(value);
    const items = question ? draft.panels.find(p => p.id === panel.id)!.questions : draft.panels;
    const from = items.findIndex(item => item.id === (question ?? panel).id), to = from + direction;
    if (to < 0 || to >= items.length) return;
    [items[from],items[to]] = [items[to],items[from]];
    try { return parseTemplate(draft); } catch { return; }
  }
  const earlierQuestions = value.panels.flatMap(p => p.questions).slice(0, question ? value.panels.flatMap(p => p.questions).findIndex(q => q.id === question.id) : panel ? value.panels.slice(0,value.panels.indexOf(panel)).flatMap(p => p.questions).length : 0);
  const valid = !issues.length;
  const testing = previewInteraction === 'test' && valid;
  useEffect(() => { if (!valid) setPreviewInteraction('design'); },[valid]);
  const contrast = contrastRatio(value.theme.primary, value.theme.onPrimary);
  const themeKeys: [keyof Pick<Theme,'primary'|'onPrimary'|'background'|'surface'|'text'|'muted'|'border'|'selected'|'focus'|'error'>,string][] = [['primary','Primary / buttons'],['onPrimary','Button text'],['background','Canvas'],['surface','Cards / inputs'],['text','Question text'],['muted','Supporting text'],['border','Borders'],['selected','Selected background'],['focus','Focus ring'],['error','Error text']];

  return <ValidationScope issues={issues}><div ref={root} className="ss-editor" onBlurCapture={() => history.breakGroup()} onChangeCapture={e => {
    const target = e.target as HTMLInputElement;
    if (!target.closest('.ss-inspector')) return;
    const label = target.getAttribute('aria-label') ?? target.closest('label')?.querySelector('span')?.textContent ?? 'template';
    const continuous = target.tagName === 'TEXTAREA' || (target.tagName === 'INPUT' && !['checkbox','radio'].includes(target.type));
    action.current = {label:`Edit ${label}`,group:continuous ? `${JSON.stringify(selection)}:${tab}:${target.dataset.fieldPath ?? label}` : undefined};
  }} onClickCapture={e => {
    const button = (e.target as HTMLElement).closest('button');
    if (button) action.current = {label:(button.getAttribute('aria-label') ?? button.textContent ?? 'Edit template').replace(/^\+\s*/, '').trim()};
  }} onKeyDown={e => {
    const target = e.target as HTMLElement;
    if (e.nativeEvent.isComposing || target.closest('.ss-preview,[data-native-undo]') || !(e.ctrlKey || e.metaKey) || e.altKey) return;
    const key = e.key.toLowerCase();
    if (key === 'z' || key === 'y') { e.preventDefault(); if (key === 'y' || e.shiftKey) history.redo(); else history.undo(); }
  }}>
    <div className="ss-editor-tools" aria-label="Edit history controls">
      <div className="ss-history-actions"><button className="ss-history-button" disabled={!history.canUndo} onClick={history.undo} title={history.undoLabel ? `Undo ${history.undoLabel}` : 'Nothing to undo'} aria-keyshortcuts="Control+Z Meta+Z">↶ <span>Undo</span></button><button className="ss-history-button" disabled={!history.canRedo} onClick={history.redo} title={history.redoLabel ? `Redo ${history.redoLabel}` : 'Nothing to redo'} aria-keyshortcuts="Control+Shift+Z Meta+Shift+Z Control+Y">↷ <span>Redo</span></button><span className="ss-history-last">{history.undoLabel ?? 'Ready for your next idea'}</span></div>
      <details className="ss-history-menu"><summary>History <span>{history.labels.length}</span></summary><div><h3>Recent changes</h3>{history.labels.length ? <ol>{history.labels.slice(-10).reverse().map((label,i) => <li key={`${history.labels.length-i}`}>{label}</li>)}</ol> : <p>No changes yet.</p>}<p>{history.redoCount ? `${history.redoCount} change${history.redoCount === 1 ? '' : 's'} available to redo.` : 'Up to 50 changes kept for this session.'}</p></div></details>
    </div>
    <aside className="ss-outline" aria-label="Survey structure">
      <div className="ss-outline-header"><span className="ss-eyebrow">YOUR SURVEY</span><span className="ss-small-badge">{value.panels.reduce((n,p) => n + p.questions.length,0)} questions</span></div>
      <button className={`ss-outline-screen ${selection.kind === 'welcome' ? 'is-active' : ''}`} onClick={() => choose({kind:'welcome'})}><span className="ss-node-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"><path d="M12 3v18M3 12h18M5.64 5.64l12.72 12.72M5.64 18.36 18.36 5.64"/></svg></span><span>Welcome screen<small>A lovely first impression</small></span></button>
      <div className="ss-outline-panels">{value.panels.map((p,pi) => <section className="ss-outline-panel" key={p.id}>
        <button title={p.title} className={`ss-panel-node ${selection.kind === 'panel' && selection.id === p.id ? 'is-active' : ''}`} onClick={() => choose({kind:'panel',id:p.id})}><span className="ss-panel-number">{String(pi+1).padStart(2,'0')}</span><span>{p.title}</span><span className="ss-node-count">{p.questions.length}</span></button>
        <div className="ss-question-nodes">{p.questions.map((q,qi) => <button className={`ss-question-node ${selection.kind === 'question' && selection.id === q.id ? 'is-active' : ''}`} key={q.id} onClick={() => choose({kind:'question',id:q.id})}><span className="ss-type-icon" aria-hidden="true">{q.type === 'text' ? 'T' : q.type === 'textarea' ? '☰' : q.type === 'rating' ? '☆' : q.type === 'checkbox' ? '☑' : q.type === 'select' ? '⌄' : '◉'}</span><span>{q.title}</span>{q.visibleWhen && <span title="Conditional question" aria-label="Conditional question">◇</span>}<span className="ss-sr-only">Question {qi+1}</span></button>)}</div>
        <button className="ss-add-question" onClick={() => { const id = newId('question'); change(d => d.panels[pi].questions.push({id,type:'text',title:'Your next thoughtful question',description:'',required:false})); choose({kind:'question',id}); }}>+ Add question</button>
      </section>)}</div>
      <button className="ss-add-panel" onClick={() => { const id = newId('panel'); change(d => d.panels.push({id,title:'A fresh perspective',description:'Let’s explore a little further.',questionsPerPage:1,questions:[{id:newId('question'),type:'text',title:'What’s on your mind?',description:'',required:false}]})); choose({kind:'panel',id}); }}>+ Add a panel</button>
      <button className={`ss-outline-screen ${selection.kind === 'ending' ? 'is-active' : ''}`} onClick={() => choose({kind:'ending'})}><span className="ss-node-icon ss-end-icon">✓</span><span>Thank you screen<small>Finish on a good note</small></span></button>
      <div className="ss-outline-footer"><span className="ss-eyebrow">BUILT TO BELONG</span><p>Your questions.<br/>Your brand. Your website.</p><span>JSON in. Possibilities out.</span></div>
    </aside>
    <section className="ss-inspector" aria-label="Survey settings">
      <div className="ss-inspector-tabs" role="tablist" aria-label="Editor tools" onKeyDown={e => {
        const tabs = ['content','theme','logic'] as const;
        const current = tabs.indexOf(tab);
        const next = e.key === 'ArrowRight' ? (current+1)%3 : e.key === 'ArrowLeft' ? (current+2)%3 : e.key === 'Home' ? 0 : e.key === 'End' ? 2 : -1;
        if(next >= 0) { e.preventDefault(); setTab(tabs[next]); e.currentTarget.querySelectorAll<HTMLButtonElement>('[role=tab]')[next].focus(); }
      }}>{(['content','theme','logic'] as const).map(t => <button id={`${editorId}-${t}`} role="tab" tabIndex={tab === t ? 0 : -1} aria-selected={tab === t} aria-controls={`${editorId}-settings`} key={t} onClick={() => setTab(t)}>{t === 'content' ? 'Content' : t === 'theme' ? 'Theme' : 'Logic'}</button>)}</div>
      <div className="ss-inspector-body" id={`${editorId}-settings`} role="tabpanel" aria-labelledby={`${editorId}-${tab}`}><ValidationScope prefix={tab === 'theme' ? ['theme'] : prefix}>
        {tab === 'content' && <>
          <span className="ss-eyebrow">{screen ? (selection.kind === 'welcome' ? 'THE OPENING MOMENT' : 'THE FINAL MOMENT') : question ? typeNames[question.type] : 'PANEL SETTINGS'}</span>
          <h2>{screen ? (selection.kind === 'welcome' ? 'A warm welcome.' : 'A thoughtful goodbye.') : question ? 'Make it a good question.' : 'Set the pace.'}</h2>
          <p className="ss-inspector-intro">{screen ? 'Give your conversation a little personality.' : question ? 'Clear, thoughtful questions get better answers.' : 'Group related questions and choose how many appear together.'}</p>
          {screen && <>
            {selection.kind === 'welcome' && <Field label="Survey title" path={['title']}><input value={value.title} onChange={e => change(d => { d.title = e.target.value; })}/></Field>}
            <Field label="Headline"><textarea rows={3} value={screen.title} onChange={e => change(d => { d[selection.kind as 'welcome'|'ending'].title = e.target.value; })}/></Field>
            <Field label="Description"><textarea rows={5} value={screen.description} onChange={e => change(d => { d[selection.kind as 'welcome'|'ending'].description = e.target.value; })}/></Field>
            <Field label="Button label"><input value={screen.button} onChange={e => change(d => { d[selection.kind as 'welcome'|'ending'].button = e.target.value; })}/></Field>
            <div className="ss-tip"><span>✧</span><p>A little warmth goes a long way. Write like you’re talking to a person.</p></div>
          </>}
          {panel && <div className="ss-reorder"><span>Reorder {question ? 'question' : 'panel'}</span><div><button className="ss-secondary" disabled={!moved(-1)} onClick={() => { const next = moved(-1); if(next) history.commit(next,action.current); }}>Move up</button><button className="ss-secondary" disabled={!moved(1)} onClick={() => { const next = moved(1); if(next) history.commit(next,action.current); }}>Move down</button></div><small>Moves preserve condition and branch dependencies.</small></div>}
          {panel && !question && <>
            <Field label="Panel title"><input value={panel.title} onChange={e => change(d => { d.panels.find(p => p.id === panel.id)!.title = e.target.value; })}/></Field>
            <Field label="Description"><textarea rows={3} value={panel.description} onChange={e => change(d => { d.panels.find(p => p.id === panel.id)!.description = e.target.value; })}/></Field>
            <Field label="Questions per page"><input type="number" min={1} max={20} value={panel.questionsPerPage} onChange={e => change(d => { d.panels.find(p => p.id === panel.id)!.questionsPerPage = Math.max(1,Math.min(20,Number(e.target.value)||1)); })}/></Field>
            <div className="ss-tip"><span>◇</span><p>Hidden questions don’t take up a slot. Pages adapt to your visitor’s answers.</p></div>
            <button className="ss-danger-button" disabled={value.panels.length < 2 || value.panels.some(p => p.branches?.some(b => b.target === panel.id))} onClick={() => { change(d => { d.panels = d.panels.filter(p => p.id !== panel.id); }); choose({kind:'welcome'}); }}>Remove panel</button>
            {value.panels.some(p => p.branches?.some(b => b.target === panel.id)) && <p className="ss-help">Remove incoming branches before deleting this panel.</p>}
          </>}
          {question && <>
            <Field label="Question type"><select value={question.type} onChange={e => changeQuestion(q => { q.type = e.target.value as Question['type']; if (['radio','select','checkbox'].includes(q.type) && !q.options?.length) q.options = [{value:'option-1',label:'First option'},{value:'option-2',label:'Second option'}]; })}>{Object.entries(typeNames).map(([key,label]) => <option key={key} value={key}>{label}</option>)}</select></Field>
            <Field label="Question"><textarea rows={3} value={question.title} onChange={e => changeQuestion(q => { q.title = e.target.value; })}/></Field>
            <Field label="Supporting text"><textarea rows={3} value={question.description} onChange={e => changeQuestion(q => { q.description = e.target.value; })}/></Field>
            <label className="ss-switch-row"><span>Required answer</span><input type="checkbox" checked={question.required} onChange={e => changeQuestion(q => { q.required = e.target.checked; })}/></label>
            {['text','textarea'].includes(question.type) && <Field label="Placeholder"><input value={question.placeholder ?? ''} onChange={e => changeQuestion(q => { q.placeholder = e.target.value; })}/></Field>}
            {['radio','select','checkbox'].includes(question.type) && <div className="ss-choice-editor" data-field-path={JSON.stringify([...prefix,'options'])} tabIndex={-1}><h3>Answer options</h3><FieldErrors path={[...prefix,'options']}/>{question.options?.map((o,i) => <div className="ss-option-edit" key={i}><Field label={`Option ${i+1} label`} path={[...prefix,'options',i,'label']}><input value={o.label} onChange={e => changeQuestion(q => { q.options![i].label = e.target.value; })}/></Field><Field label={`Option ${i+1} value`} path={[...prefix,'options',i,'value']}><input value={o.value} onChange={e => changeQuestion(q => { q.options![i].value = e.target.value; })}/></Field><button aria-label={`Remove option ${i+1}`} disabled={(question.options?.length ?? 0) <= 1} onClick={() => changeQuestion(q => { q.options!.splice(i,1); })}>×</button></div>)}<button className="ss-secondary ss-full" onClick={() => changeQuestion(q => { q.options!.push({value:newId('option'),label:'Another possibility'}); })}>+ Add option</button></div>}
            <div className="ss-property-footer"><code>{question.id}</code><span>Stable question ID</span></div>
            <button className="ss-danger-button" disabled={panel!.questions.length <= 1 || JSON.stringify(value.panels.map(p => ({visibleWhen:p.visibleWhen,branches:p.branches,conditions:p.questions.filter(q => q.id !== question.id).map(q => q.visibleWhen)}))).includes(`"key":"${question.id}"`)} onClick={() => { change(d => { d.panels.find(p => p.id === panel!.id)!.questions = d.panels.find(p => p.id === panel!.id)!.questions.filter(q => q.id !== question.id); }); choose({kind:'panel',id:panel!.id}); }}>Remove question</button>
          </>}
        </>}
        {tab === 'theme' && <>
          <span className="ss-eyebrow">MAKE IT UNMISTAKABLY YOURS</span><h2>A little colour. A lot of you.</h2><p className="ss-inspector-intro">Start with a palette, then make every detail your own.</p>
          <div className="ss-theme-presets">{[
            {name:'Iris',theme:defaultTheme},
            {name:'Forest',theme:{...defaultTheme,primary:'#24634f',background:'#edf5f0',selected:'#e3f2e9',focus:'#24634f'}},
            {name:'Rose',theme:{...defaultTheme,primary:'#ae405a',background:'#fff1f4',selected:'#fce6ec',focus:'#ae405a'}},
            {name:'Midnight',theme:{...defaultTheme,primary:'#c4b5fd',background:'#181827',surface:'#252538',text:'#f5f3ff',muted:'#c2bdd6',border:'#55506e',onPrimary:'#211a3c',selected:'#403653',focus:'#c4b5fd',error:'#ff9eae'}},
          ].map(p => <button key={p.name} onClick={() => change(d => { d.theme = structuredClone({...p.theme,swatches:d.theme.swatches}); })}><span style={{background:p.theme.background}}><i style={{background:p.theme.primary}}/><i style={{background:p.theme.surface}}/><i style={{background:p.theme.text}}/></span>{p.name}</button>)}</div>
          <h3>Survey colours</h3><div className="ss-colour-fields">{themeKeys.map(([key,label]) => <ColourField key={key} path={['theme',key]} label={label} value={value.theme[key]} onChange={colour => change(d => { d.theme[key] = colour; })}/>)}</div>
          <p className={`ss-contrast ${contrast < 4.5 ? 'ss-contrast-low' : ''}`}>Button contrast {contrast.toFixed(1)}:1 · {contrast >= 4.5 ? 'Meets AA for normal text' : 'Below AA for normal text'}</p>
          <Field label="Corner radius"><input type="range" min={0} max={32} value={value.theme.radius} onChange={e => change(d => { d.theme.radius = Number(e.target.value); })}/><span className="ss-help">{value.theme.radius}px</span></Field>
          <Field label="Transition"><select value={value.theme.motion} onChange={e => change(d => { d.theme.motion = e.target.value as Theme['motion']; })}><option value="fade">Soft fade</option><option value="slide">Gentle slide</option><option value="none">Instant</option></select></Field>
          <h3>Your saved colours</h3><div className="ss-swatches">{value.theme.swatches.map((s,i) => <div key={i}><button className="ss-swatch" style={{background:s.value}} title={`Use ${s.name} as primary`} aria-label={`Use ${s.name} as primary`} onClick={() => change(d => { d.theme.primary = s.value; })}/><span>{s.name}</span><button aria-label={`Remove ${s.name} swatch`} onClick={() => change(d => { d.theme.swatches.splice(i,1); })}>×</button></div>)}</div>
          <Field label="Colour name"><input data-native-undo maxLength={40} value={paletteName} onChange={e => setPaletteName(e.target.value)}/></Field><ColourField label="Custom colour" value={paletteColour} onChange={setPaletteColour}/><button className="ss-secondary ss-full" disabled={!paletteName.trim() || value.theme.swatches.length >= 24} onClick={() => change(d => { d.theme.swatches.push({name:paletteName.trim(),value:paletteColour}); })}>+ Save to palette</button>
          {question && <><h3>This question only</h3>{(['primary','surface','text'] as const).map(key => <ColourField key={key} path={[...prefix,'colours',key]} label={`${key} override`} value={question.colours?.[key] ?? value.theme[key]} onChange={colour => changeQuestion(q => { q.colours = {...q.colours,[key]:colour}; })}/>)}<button className="ss-quiet" onClick={() => changeQuestion(q => { delete q.colours; })}>Reset question colours</button></>}
        </>}
        {tab === 'logic' && <>
          <span className="ss-eyebrow">A CONVERSATION THAT ADAPTS</span><h2>Follow their lead.</h2><p className="ss-inspector-intro">Show a question or panel when an earlier answer or a value from your website matches.</p>
          {(question || panel) ? <>
            <h3>{question ? 'Show this question when' : 'Show this panel when'}</h3>
            <ConditionEditor path={[...prefix,'visibleWhen']} value={question ? question.visibleWhen : panel?.visibleWhen} questions={earlierQuestions} onChange={condition => question ? changeQuestion(q => { q.visibleWhen = condition; }) : change(d => { d.panels.find(p => p.id === panel!.id)!.visibleWhen = condition; })}/>
            {!question && panel && <><h3>Branch after this panel</h3><p className="ss-help">First matching rule wins. Branches go forward to keep every journey finite.</p>{panel.branches?.map((branch,bi) => <ValidationScope key={bi} prefix={['panels',panelIndex,'branches',bi]}><div className="ss-branch"><ConditionEditor path={['panels',panelIndex,'branches',bi,'when']} value={branch.when} questions={value.panels.slice(0,value.panels.indexOf(panel)+1).flatMap(p => p.questions)} required onChange={condition => { if (condition) change(d => { d.panels.find(p => p.id === panel.id)!.branches![bi].when = condition; }); }}/><Field label="Go to panel"><select value={branch.target} onChange={e => change(d => { d.panels.find(p => p.id === panel.id)!.branches![bi].target = e.target.value; })}>{value.panels.slice(value.panels.indexOf(panel)+1).map(p => <option value={p.id} key={p.id}>{p.title}</option>)}</select></Field><button className="ss-danger-button" onClick={() => change(d => { d.panels.find(p => p.id === panel.id)!.branches!.splice(bi,1); })}>Remove branch</button></div></ValidationScope>)}<button className="ss-secondary ss-full" disabled={value.panels.indexOf(panel) === value.panels.length-1} onClick={() => change(d => { const p = d.panels.find(p => p.id === panel.id)!; (p.branches ??= []).push({when:{source:'context',key:'plan',operator:'equals',value:'pro'},target:d.panels[d.panels.indexOf(p)+1].id}); })}>+ Add branch</button></>}
          </> : <div className="ss-tip"><span>◇</span><p>Select a question or panel in the outline to add conditions. Welcome and thank-you screens bookend every journey.</p></div>}
          <div className="ss-tip"><span>⌘</span><p>Parent values are separate from answers. Try the Pro context control above to reveal a bonus question.</p></div>
        </>}
      </ValidationScope></div>
      <div className={`ss-validation ${valid ? '' : 'has-errors'}`}>{valid ? <span>✓ Template is valid</span> : <><button className="ss-validation-toggle" aria-expanded={showIssues} onClick={() => setShowIssues(v => !v)}>{issues.length} {issues.length === 1 ? 'issue' : 'issues'} to fix <span>{showIssues ? 'Hide details' : 'Show details'}</span></button>{showIssues && <ul className="ss-validation-issues" aria-label="Template issues">{issues.map((issue,i) => <li key={`${JSON.stringify(issue.path)}:${i}`}><button onClick={() => focusIssue(issue)}><strong>{describeTemplatePath(issue.path)}</strong><span>{issue.message}</span></button></li>)}</ul>}</>}</div>
    </section>
    <section className="ss-preview" aria-label="Live survey preview">
      <header className="ss-preview-toolbar"><div className="ss-preview-modes" role="group" aria-label="Preview interaction"><button aria-pressed={!testing} onClick={() => setPreviewInteraction('design')}>Design</button><button aria-pressed={testing} disabled={!valid} title={valid ? 'Run the real survey flow' : 'Fix template issues before testing'} onClick={() => { if(!testing) { setPreviewInteraction('test'); setRestart(n => n+1); } }}>Test flow</button></div><div className="ss-preview-controls"><button aria-label="Desktop preview" aria-pressed={previewMode === 'desktop'} onClick={() => setPreviewMode('desktop')}>▱</button><button aria-label="Mobile preview" aria-pressed={previewMode === 'mobile'} onClick={() => setPreviewMode('mobile')}>▯</button><button className="ss-restart" onClick={() => { if(testing) setRestart(n => n+1); else choose({kind:'welcome'}); }}>↻ <span>Restart</span></button></div></header>
      <div className={`ss-preview-canvas ${previewMode === 'mobile' ? 'ss-preview-mobile' : ''}`} style={{'--ss-canvas':value.theme.background} as CSSProperties}>
        <div className="ss-preview-label">{testing ? 'TESTING THE REAL SURVEY JOURNEY' : 'SELECT A QUESTION TO MAKE IT YOURS'}</div>
        <div className="ss-preview-device">{testing ? <SurveyPlayer key={restart} template={value} context={context} onComplete={onComplete}/> : <SurveyDesignPreview template={value} selection={selection} onSelect={choose} onInspect={inspectFromPreview}/>}</div>
        <p className="ss-preview-caption">{testing ? 'Conditions, branching and validation are active.' : 'All questions are shown in Design. Test flow follows your conditions.'}</p>
      </div>
    </section>
  </div></ValidationScope>;
});

function ColourField({label,value,onChange,path}: {label:string;value:string;onChange:(value:string)=>void;path?:TemplatePath}) {
  const validation = useFieldValidation(undefined,path);
  const errorId = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const messages = [...validation.messages,...(draft !== null && !/^#[\da-fA-F]{6}$/.test(draft) ? ['Use a six-digit hex colour, such as #6554d9.'] : [])];
  useEffect(() => setDraft(null),[value]);
  return <div className="ss-colour-field" data-field-path={validation.key}><span>{label}</span><label className="ss-colour-value"><input type="color" aria-label={`${label} picker`} value={value} onChange={e => { setDraft(null); onChange(e.target.value); }}/><input aria-label={`${label} hex`} data-field-path={validation.key} aria-invalid={!!messages.length} aria-describedby={messages.length ? errorId : undefined} value={draft ?? value} maxLength={7} spellCheck={false} onBlur={() => setDraft(null)} onChange={e => { const next = e.target.value; setDraft(next); if (/^#[\da-fA-F]{6}$/.test(next)) { onChange(next); setDraft(null); } }}/></label>{!!messages.length && <span className="ss-field-error" id={errorId}>{messages.join(' ')}</span>}</div>;
}
type ConditionEditorProps = {value?:Condition;onChange:(condition:Condition|undefined)=>void;questions:Question[];required?:boolean;path:TemplatePath};
function ConditionEditor(props:ConditionEditorProps) {
  return <ValidationScope prefix={props.path}><div data-field-path={JSON.stringify(props.path)} tabIndex={-1}><ConditionFields {...props}/></div></ValidationScope>;
}
function ConditionFields({value,onChange,questions,required=false}:ConditionEditorProps) {
  const simple = value && 'source' in value ? value : undefined;
  if (!value) return <button className="ss-secondary ss-full" onClick={() => onChange({source:'context',key:'plan',operator:'equals',value:'pro'})}>+ Add a condition</button>;
  if (!simple) return <><p className="ss-help">This imported condition combines multiple rules. It is preserved in your template.</p><pre className="ss-condition-json">{JSON.stringify(value,null,2)}</pre><button className="ss-secondary" onClick={() => onChange({source:'context',key:'plan',operator:'equals',value:'pro'})}>Use a simple condition</button>{!required && <button className="ss-quiet" onClick={() => onChange(undefined)}>Remove condition</button>}</>;
  const update = (patch: Partial<typeof simple>) => onChange({...simple,...patch});
  const valueType = simple.value === null ? 'null' : typeof simple.value === 'number' ? 'number' : typeof simple.value === 'boolean' ? 'boolean' : 'string';
  return <div className="ss-condition-editor"><Field label="Value from"><select value={simple.source} onChange={e => update({source:e.target.value as 'context'|'answer',key:e.target.value === 'answer' ? questions[0]?.id ?? 'missing-question' : 'plan'})}><option value="context">Parent context</option><option value="answer" disabled={!questions.length}>Earlier answer</option></select></Field>
    <Field name="key" label={simple.source === 'context' ? 'Context key' : 'Question'}>{simple.source === 'context' ? <input value={simple.key} placeholder="flags.isMember" onChange={e => update({key:e.target.value})}/> : <select value={simple.key} onChange={e => update({key:e.target.value})}>{!questions.some(q => q.id === simple.key) && <option value={simple.key} disabled>Choose an earlier question</option>}{questions.map(q => <option value={q.id} key={q.id}>{q.title}</option>)}</select>}</Field>
    <Field label="Comparison"><select value={simple.operator} onChange={e => update({operator:e.target.value as typeof simple.operator})}><option value="equals">Equals</option><option value="notEquals">Does not equal</option><option value="contains">Contains</option><option value="exists">Has a value</option></select></Field>
    {simple.operator !== 'exists' && <><Field label="Value type"><select value={valueType} onChange={e => update({value:e.target.value === 'boolean' ? true : e.target.value === 'number' ? 0 : e.target.value === 'null' ? null : ''})}><option value="string">Text</option><option value="boolean">Boolean</option><option value="number">Number</option><option value="null">Null</option></select></Field>{valueType !== 'null' && <Field label="Matches value">{valueType === 'boolean' ? <select value={String(simple.value)} onChange={e => update({value:e.target.value === 'true'})}><option value="true">true</option><option value="false">false</option></select> : <input type={valueType === 'number' ? 'number' : 'text'} value={String(simple.value ?? '')} onChange={e => update({value:valueType === 'number' ? Number(e.target.value) : e.target.value as Scalar})}/>}</Field>}</>}
    {!required && <button className="ss-quiet" onClick={() => onChange(undefined)}>Remove condition</button>}
  </div>;
}
