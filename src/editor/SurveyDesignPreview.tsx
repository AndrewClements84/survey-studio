import { type CSSProperties } from 'react';
import { QuestionField } from '../react/SurveyPlayer';
import { themeVariables } from '../core/theme';
import type { SurveyTemplate } from '../core/schema';

export type EditorSelection = { kind:'welcome'|'ending' } | { kind:'panel'|'question'; id:string };
export function resolveSelection(template:SurveyTemplate, selected:EditorSelection):EditorSelection {
  if (!('id' in selected)) return selected;
  const exists = selected.kind === 'panel' ? template.panels.some(p => p.id === selected.id) : template.panels.some(p => p.questions.some(q => q.id === selected.id));
  return exists ? selected : {kind:'welcome'};
}

export function SurveyDesignPreview({template,selection,onSelect,onInspect=onSelect}: {template:SurveyTemplate;selection:EditorSelection;onSelect:(selection:EditorSelection)=>void;onInspect?:(selection:EditorSelection)=>void}) {
  const target = resolveSelection(template,selection);
  const pages = template.panels.flatMap(p => {
    const size = Math.max(1,p.questionsPerPage);
    return Array.from({length:Math.ceil(p.questions.length/size)},(_,i) => ({panel:p,questions:p.questions.slice(i*size,(i+1)*size)}));
  });
  const index = 'id' in target ? Math.max(0,pages.findIndex(page => target.kind === 'question' ? page.questions.some(q => q.id === target.id) : page.panel.id === target.id)) : -1;
  const page = pages[index];
  const isScreen = target.kind === 'welcome' || target.kind === 'ending';
  const screen = isScreen ? template[target.kind as 'welcome'|'ending'] : undefined;
  function go(index:number) {
    if (index < 0) onSelect({kind:'welcome'});
    else if (index >= pages.length) onSelect({kind:'ending'});
    else onSelect({kind:'question',id:pages[index].questions[0].id});
  }
  return <div className="ss-player ss-design-player" style={themeVariables(template.theme) as CSSProperties} data-motion={template.theme.motion} aria-label="Survey design preview">
    <div className="ss-player-top"><span className="ss-eyebrow">{template.title || 'Untitled survey'}</span><span className="ss-player-count">{target.kind === 'welcome' ? 'Welcome screen' : target.kind === 'ending' ? 'Thank-you screen' : `Page ${index+1} of ${pages.length}`}</span></div>
    <div className="ss-progress"><div style={{width:`${target.kind === 'ending' ? 100 : index < 0 ? 0 : (index+1)/Math.max(1,pages.length)*100}%`}}/></div>
    <div className="ss-stage" key={isScreen ? target.kind : `${page?.panel.id}:${page?.questions[0]?.id}`}>
      {screen ? <div className="ss-screen">
        <div className={`ss-screen-symbol ${target.kind === 'ending' ? 'ss-success' : ''}`} aria-hidden="true">{target.kind === 'ending' ? '✓' : '✳'}</div>
        <span className="ss-eyebrow">{target.kind === 'welcome' ? 'YOUR PERSPECTIVE MATTERS' : 'THAT’S A WRAP'}</span>
        <h2>{screen.title || 'Add a headline'}</h2><p>{screen.description}</p>
        <button className="ss-primary" onClick={() => target.kind === 'welcome' ? go(0) : onSelect({kind:'welcome'})}>{screen.button || 'Add a button label'}</button>
        <button className="ss-design-screen-edit" onClick={() => onInspect(target)}>Edit this screen</button>
      </div> : page ? <>
        <header className="ss-panel-heading"><span className="ss-eyebrow">DESIGN PREVIEW</span><h2><button className="ss-design-heading" onClick={() => onInspect({kind:'panel',id:page.panel.id})} aria-label={`Edit panel: ${page.panel.title}`}>{page.panel.title || 'Untitled panel'}</button></h2><p>{page.panel.description}</p>{page.panel.visibleWhen && <span className="ss-design-condition">Conditional panel · shown for editing</span>}</header>
        <div className="ss-questions">{page.questions.map(q => <div key={q.id} className={`ss-design-question ${target.kind === 'question' && target.id === q.id ? 'is-selected' : ''}`}>
          {q.visibleWhen && <span className="ss-design-condition">Conditional · shown for editing</span>}
          <div aria-hidden="true"><QuestionField question={{...q,title:q.title || 'Untitled question'}} disabled value={undefined} onChange={() => {}}/></div>
          <button className="ss-design-select" aria-label={`Edit preview question: ${q.title || 'Untitled question'}`} aria-pressed={target.kind === 'question' && target.id === q.id} onClick={() => onInspect({kind:'question',id:q.id})}><span className="ss-sr-only">Edit {q.title || 'Untitled question'}</span></button>
        </div>)}</div>
        <div className="ss-player-actions"><button className="ss-quiet" onClick={() => go(index-1)}>Previous page</button><button className="ss-primary" onClick={() => go(index+1)}>{index === pages.length-1 ? 'Thank-you screen' : 'Next page'}</button></div>
      </> : <p>Add a question to preview this panel.</p>}
    </div>
    <footer className="ss-player-footer">Design view · select a question to edit it</footer>
  </div>;
}
