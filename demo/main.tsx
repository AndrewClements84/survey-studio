import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { SurveyEditor, type SurveyEditorHandle } from '../src/editor';
import { exampleTemplate } from '../src/core/example';
import { describeTemplatePath, getTemplateIssues, parseTemplate, type SurveyTemplate } from '../src';
import type { Submission } from '../src';
import '../src/styles.css';
import './studio.css';

const storageKey = 'survey-studio:draft:v1';
function load(): SurveyTemplate { try { const saved = localStorage.getItem(storageKey); return saved ? parseTemplate(saved) : structuredClone(exampleTemplate); } catch { return structuredClone(exampleTemplate); } }
function download(name: string, value: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json'}));
  const anchor = document.createElement('a'); anchor.href = url; anchor.download = name; anchor.click(); setTimeout(() => URL.revokeObjectURL(url),1000);
}
function App() {
  const [template,setTemplate] = useState(load);
  const [saveStatus,setSaveStatus] = useState('Draft saved locally');
  const [pro,setPro] = useState(false);
  const [modal,setModal] = useState<'json'|'response'|null>(null);
  const [json,setJson] = useState('');
  const [error,setError] = useState('');
  const [notice,setNotice] = useState('');
  const [submission,setSubmission] = useState<Submission|null>(null);
  const file = useRef<HTMLInputElement>(null);
  const editor = useRef<SurveyEditorHandle>(null);
  useEffect(() => {
    setSaveStatus('Saving draft…');
    const timer = setTimeout(() => { try { const valid = parseTemplate(template); localStorage.setItem(storageKey,JSON.stringify(valid)); setSaveStatus('Draft saved locally'); } catch { setSaveStatus('Draft has unsaved changes'); } },350);
    return () => clearTimeout(timer);
  },[template]);
  useEffect(() => { if (notice) { const t = setTimeout(() => setNotice(''),3500); return () => clearTimeout(t); } },[notice]);
  function exportTemplate() {
    try { const valid = parseTemplate(template); download(`${valid.id}.json`,valid); setNotice('Your survey template is ready to take anywhere.'); }
    catch { setNotice('Choose an issue in the editor to fix it before exporting.'); editor.current?.focusValidation(); }
  }
  return <div className="studio-app">
    <header className="studio-header"><a className="studio-brand" href="https://github.com/AndrewClements84/survey-studio" target="_blank" rel="noreferrer"><img src="./brand/mark.svg" alt=""/><span>survey<span className="studio-brand-light">studio</span><small>LET CURIOSITY LEAD.</small></span></a>
      <div className="studio-document"><span className="studio-document-icon" aria-hidden="true">▤</span><div><strong>{template.title}</strong><span>{saveStatus}</span></div><span className="studio-alpha">ALPHA 02</span></div>
      <nav className="studio-actions" aria-label="Template actions"><input ref={file} type="file" accept=".json,application/json" hidden onChange={async e => { const selected = e.target.files?.[0]; if(!selected) return; try { if(selected.size > 1_000_000) throw new Error('Choose a JSON file under 1 MB.'); setTemplate(parseTemplate(await selected.text())); setNotice('Template imported. Make yourself at home.'); } catch (err) { setNotice(err instanceof Error ? err.message : 'Could not import that template.'); } e.target.value = ''; }}/><button className="studio-button studio-import" onClick={() => file.current?.click()}>Import</button><button className="studio-button" onClick={() => { setJson(JSON.stringify(template,null,2)); setError(''); setModal('json'); }}><span aria-hidden="true">{'{ }'}</span> JSON</button><button className="studio-button studio-button-dark" onClick={exportTemplate}>Export template <span aria-hidden="true">↓</span></button></nav>
    </header>
    <div className="studio-subbar"><div><span className="studio-project-tag">THE STUDIO</span><span className="studio-subtitle">Make every question count.</span></div><div className="studio-context"><span>Test parent context</span><code>plan: {pro ? 'pro' : 'free'}</code><label><input type="checkbox" checked={pro} onChange={e => setPro(e.target.checked)}/><span>Pro</span></label>{submission && <button className="studio-response-button" onClick={() => setModal('response')}>View last response</button>}</div></div>
    <main><SurveyEditor ref={editor} value={template} onChange={setTemplate} context={{plan:pro ? 'pro' : 'free'}} onComplete={s => { setSubmission(s); setNotice('Preview complete. Response is available in “View last response”.'); }}/></main>
    <footer className="studio-footer"><span>Designed for better conversations.</span><a href="https://github.com/AndrewClements84/survey-studio" target="_blank" rel="noreferrer">Open source in progress · View on GitHub</a><span>Your draft stays in this browser.</span></footer>
    {notice && <div className="studio-toast" role="status">{notice}</div>}
    {modal && <Modal title={modal === 'json' ? 'Your survey, in a portable little file.' : 'A conversation, captured.'} onClose={() => setModal(null)}>
      <p>{modal === 'json' ? 'Edit the template directly. It is validated before replacing your draft. Conditions can combine all, any, and not rules.' : 'Preview responses stay in memory. Connect onComplete or survey-complete to your own backend to store real responses.'}</p>
      {modal === 'json' ? <><label className="studio-json-label">Template JSON<textarea spellCheck={false} value={json} onChange={e => setJson(e.target.value)}/></label>{error && <p className="studio-modal-error" role="alert">{error}</p>}<div className="studio-modal-actions"><button className="studio-button" onClick={() => setModal(null)}>Cancel</button><button className="studio-button studio-button-dark" onClick={() => { try { setTemplate(parseTemplate(json)); setModal(null); setNotice('Template updated.'); } catch(err) { setError(getTemplateIssues(json).map(issue => `${describeTemplatePath(issue.path)}: ${issue.message}`).join('\n')); } }}>Apply JSON</button></div></> : <><pre className="studio-response-json">{JSON.stringify(submission,null,2)}</pre><button className="studio-button studio-button-dark" onClick={() => download('survey-response.json',submission)}>Download response</button></>}
    </Modal>}
  </div>;
}
function Modal({title,onClose,children}: {title:string;onClose:()=>void;children:React.ReactNode}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { const node = dialog.current!; node.showModal(); return () => node.close(); },[]);
  return <dialog ref={dialog} className="studio-modal" aria-labelledby="studio-modal-title" onCancel={onClose}><header><h2 id="studio-modal-title">{title}</h2><button className="studio-button" aria-label="Close dialog" onClick={onClose}>×</button></header>{children}</dialog>;
}
createRoot(document.getElementById('root')!).render(<React.StrictMode><App/></React.StrictMode>);
