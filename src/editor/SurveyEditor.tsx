import { useId, useState, type CSSProperties } from 'react';
import { SurveyPlayer } from '../react/SurveyPlayer';
import { contrastRatio, defaultTheme } from '../core/theme';
import { parseTemplate, type Condition, type Context, type Question, type Scalar, type SurveyTemplate, type Theme } from '../core/schema';
import type { Submission } from '../core/engine';

type Selection = { kind:'welcome'|'ending' } | { kind:'panel'|'question'; id:string };
export interface SurveyEditorProps {
  value: SurveyTemplate;
  onChange: (template: SurveyTemplate) => void;
  context?: Context;
  onComplete?: (submission: Submission) => void | Promise<void>;
}
const typeNames: Record<Question['type'],string> = { text:'Short answer', textarea:'Long answer', radio:'Multiple choice', checkbox:'Checkboxes', select:'Dropdown', rating:'Rating' };
function newId(prefix: string) { return `${prefix}-${crypto.randomUUID().slice(0,8)}`; }

export function SurveyEditor({ value, onChange, context = {}, onComplete }: SurveyEditorProps) {
  const [selection, setSelection] = useState<Selection>({kind:'welcome'});
  const [tab, setTab] = useState<'content'|'theme'|'logic'>('content');
  const [previewMode, setPreviewMode] = useState<'desktop'|'mobile'>('desktop');
  const [restart, setRestart] = useState(0);
  const [paletteName, setPaletteName] = useState('My colour');
  const [paletteColour, setPaletteColour] = useState('#6554d9');
  const editorId = useId();
  const panel = 'id' in selection ? value.panels.find(p => p.id === selection.id || p.questions.some(q => q.id === selection.id)) : undefined;
  const question = selection.kind === 'question' ? panel?.questions.find(q => q.id === selection.id) : undefined;
  const isScreen = selection.kind === 'welcome' || selection.kind === 'ending';
  const screen = isScreen ? value[selection.kind as 'welcome'|'ending'] : undefined;
  function change(fn: (draft: SurveyTemplate) => void) { const draft = structuredClone(value); fn(draft); onChange(draft); }
  function changeQuestion(fn: (q: Question) => void) { if (!question || !panel) return; change(d => fn(d.panels.find(p => p.id === panel.id)!.questions.find(q => q.id === question.id)!)); }
  function choose(s: Selection) { setSelection(s); setTab('content'); }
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
  let valid = true;
  try { parseTemplate(value); } catch { valid = false; }
  const contrast = contrastRatio(value.theme.primary, value.theme.onPrimary);
  const themeKeys: [keyof Pick<Theme,'primary'|'onPrimary'|'background'|'surface'|'text'|'muted'|'border'|'selected'|'focus'|'error'>,string][] = [['primary','Primary / buttons'],['onPrimary','Button text'],['background','Canvas'],['surface','Cards / inputs'],['text','Question text'],['muted','Supporting text'],['border','Borders'],['selected','Selected background'],['focus','Focus ring'],['error','Error text']];

  return <div className="ss-editor">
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
      <div className="ss-inspector-body" id={`${editorId}-settings`} role="tabpanel" aria-labelledby={`${editorId}-${tab}`}>
        {tab === 'content' && <>
          <span className="ss-eyebrow">{screen ? (selection.kind === 'welcome' ? 'THE OPENING MOMENT' : 'THE FINAL MOMENT') : question ? typeNames[question.type] : 'PANEL SETTINGS'}</span>
          <h2>{screen ? (selection.kind === 'welcome' ? 'A warm welcome.' : 'A thoughtful goodbye.') : question ? 'Make it a good question.' : 'Set the pace.'}</h2>
          <p className="ss-inspector-intro">{screen ? 'Give your conversation a little personality.' : question ? 'Clear, thoughtful questions get better answers.' : 'Group related questions and choose how many appear together.'}</p>
          {screen && <>
            {selection.kind === 'welcome' && <Field label="Survey title"><input value={value.title} onChange={e => change(d => { d.title = e.target.value; })}/></Field>}
            <Field label="Headline"><textarea rows={3} value={screen.title} onChange={e => change(d => { d[selection.kind as 'welcome'|'ending'].title = e.target.value; })}/></Field>
            <Field label="Description"><textarea rows={5} value={screen.description} onChange={e => change(d => { d[selection.kind as 'welcome'|'ending'].description = e.target.value; })}/></Field>
            <Field label="Button label"><input value={screen.button} onChange={e => change(d => { d[selection.kind as 'welcome'|'ending'].button = e.target.value; })}/></Field>
            <div className="ss-tip"><span>✧</span><p>A little warmth goes a long way. Write like you’re talking to a person.</p></div>
          </>}
          {panel && <div className="ss-reorder"><span>Reorder {question ? 'question' : 'panel'}</span><div><button className="ss-secondary" disabled={!moved(-1)} onClick={() => { const next = moved(-1); if(next) onChange(next); }}>Move up</button><button className="ss-secondary" disabled={!moved(1)} onClick={() => { const next = moved(1); if(next) onChange(next); }}>Move down</button></div><small>Moves preserve condition and branch dependencies.</small></div>}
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
            {['radio','select','checkbox'].includes(question.type) && <div className="ss-choice-editor"><h3>Answer options</h3>{question.options?.map((o,i) => <div className="ss-option-edit" key={i}><label><span>Label {i+1}</span><input aria-label={`Option ${i+1} label`} value={o.label} onChange={e => changeQuestion(q => { q.options![i].label = e.target.value; })}/></label><label><span>Value</span><input aria-label={`Option ${i+1} value`} value={o.value} onChange={e => changeQuestion(q => { q.options![i].value = e.target.value; })}/></label><button aria-label={`Remove option ${i+1}`} disabled={(question.options?.length ?? 0) <= 1} onClick={() => changeQuestion(q => { q.options!.splice(i,1); })}>×</button></div>)}<button className="ss-secondary ss-full" onClick={() => changeQuestion(q => { q.options!.push({value:newId('option'),label:'Another possibility'}); })}>+ Add option</button></div>}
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
          <h3>Survey colours</h3><div className="ss-colour-fields">{themeKeys.map(([key,label]) => <ColourField key={key} label={label} value={value.theme[key]} onChange={colour => change(d => { d.theme[key] = colour; })}/>)}</div>
          <p className={`ss-contrast ${contrast < 4.5 ? 'ss-contrast-low' : ''}`}>Button contrast {contrast.toFixed(1)}:1 · {contrast >= 4.5 ? 'Meets AA for normal text' : 'Below AA for normal text'}</p>
          <Field label="Corner radius"><input type="range" min={0} max={32} value={value.theme.radius} onChange={e => change(d => { d.theme.radius = Number(e.target.value); })}/><span className="ss-help">{value.theme.radius}px</span></Field>
          <Field label="Transition"><select value={value.theme.motion} onChange={e => change(d => { d.theme.motion = e.target.value as Theme['motion']; })}><option value="fade">Soft fade</option><option value="slide">Gentle slide</option><option value="none">Instant</option></select></Field>
          <h3>Your saved colours</h3><div className="ss-swatches">{value.theme.swatches.map((s,i) => <div key={i}><button className="ss-swatch" style={{background:s.value}} title={`Use ${s.name} as primary`} aria-label={`Use ${s.name} as primary`} onClick={() => change(d => { d.theme.primary = s.value; })}/><span>{s.name}</span><button aria-label={`Remove ${s.name} swatch`} onClick={() => change(d => { d.theme.swatches.splice(i,1); })}>×</button></div>)}</div>
          <Field label="Colour name"><input maxLength={40} value={paletteName} onChange={e => setPaletteName(e.target.value)}/></Field><ColourField label="Custom colour" value={paletteColour} onChange={setPaletteColour}/><button className="ss-secondary ss-full" disabled={!paletteName.trim() || value.theme.swatches.length >= 24} onClick={() => change(d => { d.theme.swatches.push({name:paletteName.trim(),value:paletteColour}); })}>+ Save to palette</button>
          {question && <><h3>This question only</h3>{(['primary','surface','text'] as const).map(key => <ColourField key={key} label={`${key} override`} value={question.colours?.[key] ?? value.theme[key]} onChange={colour => changeQuestion(q => { q.colours = {...q.colours,[key]:colour}; })}/>)}<button className="ss-quiet" onClick={() => changeQuestion(q => { delete q.colours; })}>Reset question colours</button></>}
        </>}
        {tab === 'logic' && <>
          <span className="ss-eyebrow">A CONVERSATION THAT ADAPTS</span><h2>Follow their lead.</h2><p className="ss-inspector-intro">Show a question or panel when an earlier answer or a value from your website matches.</p>
          {(question || panel) ? <>
            <h3>{question ? 'Show this question when' : 'Show this panel when'}</h3>
            <ConditionEditor value={question ? question.visibleWhen : panel?.visibleWhen} questions={earlierQuestions} onChange={condition => question ? changeQuestion(q => { q.visibleWhen = condition; }) : change(d => { d.panels.find(p => p.id === panel!.id)!.visibleWhen = condition; })}/>
            {!question && panel && <><h3>Branch after this panel</h3><p className="ss-help">First matching rule wins. Branches go forward to keep every journey finite.</p>{panel.branches?.map((branch,bi) => <div className="ss-branch" key={bi}><ConditionEditor value={branch.when} questions={value.panels.slice(0,value.panels.indexOf(panel)+1).flatMap(p => p.questions)} required onChange={condition => { if (condition) change(d => { d.panels.find(p => p.id === panel.id)!.branches![bi].when = condition; }); }}/><Field label="Go to panel"><select value={branch.target} onChange={e => change(d => { d.panels.find(p => p.id === panel.id)!.branches![bi].target = e.target.value; })}>{value.panels.slice(value.panels.indexOf(panel)+1).map(p => <option value={p.id} key={p.id}>{p.title}</option>)}</select></Field><button className="ss-danger-button" onClick={() => change(d => { d.panels.find(p => p.id === panel.id)!.branches!.splice(bi,1); })}>Remove branch</button></div>)}<button className="ss-secondary ss-full" disabled={value.panels.indexOf(panel) === value.panels.length-1} onClick={() => change(d => { const p = d.panels.find(p => p.id === panel.id)!; (p.branches ??= []).push({when:{source:'context',key:'plan',operator:'equals',value:'pro'},target:d.panels[d.panels.indexOf(p)+1].id}); })}>+ Add branch</button></>}
          </> : <div className="ss-tip"><span>◇</span><p>Select a question or panel in the outline to add conditions. Welcome and thank-you screens bookend every journey.</p></div>}
          <div className="ss-tip"><span>⌘</span><p>Parent values are separate from answers. Try the Pro context control above to reveal a bonus question.</p></div>
        </>}
      </div>
      <div className={`ss-validation ${valid ? '' : 'has-errors'}`}>{valid ? '✓ Template is valid' : 'Some fields need attention before export'}</div>
    </section>
    <section className="ss-preview" aria-label="Live survey preview">
      <header className="ss-preview-toolbar"><div><span className="ss-live-dot"/><strong>Live preview</strong><span className="ss-preview-hint">Every change, in the moment</span></div><div className="ss-preview-controls"><button aria-label="Desktop preview" aria-pressed={previewMode === 'desktop'} onClick={() => setPreviewMode('desktop')}>▱</button><button aria-label="Mobile preview" aria-pressed={previewMode === 'mobile'} onClick={() => setPreviewMode('mobile')}>▯</button><button className="ss-restart" onClick={() => setRestart(n => n+1)}>↻ <span>Restart</span></button></div></header>
      <div className={`ss-preview-canvas ${previewMode === 'mobile' ? 'ss-preview-mobile' : ''}`} style={{'--ss-canvas':value.theme.background} as CSSProperties}>
        <div className="ss-preview-label">A SPACE FOR THEIR PERSPECTIVE</div>
        <div className="ss-preview-device"><SurveyPlayer key={restart} template={value} context={context} onComplete={onComplete}/></div>
        <p className="ss-preview-caption">Thoughtful questions deserve a beautiful home.</p>
      </div>
    </section>
  </div>;
}

function Field({label,children}: { label:string; children:React.ReactNode }) { return <label className="ss-field"><span>{label}</span>{children}</label>; }
function ColourField({label,value,onChange}: {label:string;value:string;onChange:(value:string)=>void}) {
  const [draft, setDraft] = useState<string | null>(null);
  return <div className="ss-colour-field"><span>{label}</span><label className="ss-colour-value"><input type="color" aria-label={`${label} picker`} value={value} onChange={e => { setDraft(null); onChange(e.target.value); }}/><input aria-label={`${label} hex`} value={draft ?? value} maxLength={7} spellCheck={false} onBlur={() => setDraft(null)} onChange={e => { const next = e.target.value; setDraft(next); if (/^#[\da-fA-F]{6}$/.test(next)) { onChange(next); setDraft(null); } }}/></label></div>;
}
function ConditionEditor({value,onChange,questions,required=false}: {value?:Condition;onChange:(condition:Condition|undefined)=>void;questions:Question[];required?:boolean}) {
  const simple = value && 'source' in value ? value : undefined;
  if (!value) return <button className="ss-secondary ss-full" onClick={() => onChange({source:'context',key:'plan',operator:'equals',value:'pro'})}>+ Add a condition</button>;
  if (!simple) return <><p className="ss-help">This imported condition combines multiple rules. It is preserved in your template.</p><pre className="ss-condition-json">{JSON.stringify(value,null,2)}</pre><button className="ss-secondary" onClick={() => onChange({source:'context',key:'plan',operator:'equals',value:'pro'})}>Use a simple condition</button>{!required && <button className="ss-quiet" onClick={() => onChange(undefined)}>Remove condition</button>}</>;
  const update = (patch: Partial<typeof simple>) => onChange({...simple,...patch});
  const valueType = simple.value === null ? 'null' : typeof simple.value === 'number' ? 'number' : typeof simple.value === 'boolean' ? 'boolean' : 'string';
  return <div className="ss-condition-editor"><Field label="Value from"><select value={simple.source} onChange={e => update({source:e.target.value as 'context'|'answer',key:e.target.value === 'answer' ? questions[0]?.id ?? 'missing-question' : 'plan'})}><option value="context">Parent context</option><option value="answer" disabled={!questions.length}>Earlier answer</option></select></Field>
    <Field label={simple.source === 'context' ? 'Context key' : 'Question'}>{simple.source === 'context' ? <input value={simple.key} placeholder="flags.isMember" onChange={e => update({key:e.target.value})}/> : <select value={simple.key} onChange={e => update({key:e.target.value})}>{questions.map(q => <option value={q.id} key={q.id}>{q.title}</option>)}</select>}</Field>
    <Field label="Comparison"><select value={simple.operator} onChange={e => update({operator:e.target.value as typeof simple.operator})}><option value="equals">Equals</option><option value="notEquals">Does not equal</option><option value="contains">Contains</option><option value="exists">Has a value</option></select></Field>
    {simple.operator !== 'exists' && <><Field label="Value type"><select value={valueType} onChange={e => update({value:e.target.value === 'boolean' ? true : e.target.value === 'number' ? 0 : e.target.value === 'null' ? null : ''})}><option value="string">Text</option><option value="boolean">Boolean</option><option value="number">Number</option><option value="null">Null</option></select></Field>{valueType !== 'null' && <Field label="Matches value">{valueType === 'boolean' ? <select value={String(simple.value)} onChange={e => update({value:e.target.value === 'true'})}><option value="true">true</option><option value="false">false</option></select> : <input type={valueType === 'number' ? 'number' : 'text'} value={String(simple.value ?? '')} onChange={e => update({value:valueType === 'number' ? Number(e.target.value) : e.target.value as Scalar})}/>}</Field>}</>}
    {!required && <button className="ss-quiet" onClick={() => onChange(undefined)}>Remove condition</button>}
  </div>;
}
