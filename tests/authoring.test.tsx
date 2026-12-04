import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRef, useState } from 'react';
import { SurveyEditor, type SurveyEditorHandle } from '../src/editor';
import { exampleTemplate } from '../src/core/example';
import { describeTemplatePath, getTemplateIssues, parseTemplate, type SurveyTemplate } from '../src';

afterEach(cleanup);
const example = () => structuredClone(exampleTemplate);
function setup(initial=example()) {
  let latest = initial;
  function Host() {
    const [template,setTemplate] = useState(initial);
    const ref = useRef<SurveyEditorHandle>(null);
    return <><button onClick={() => setTemplate({...example(),id:'imported-survey',title:'Imported survey'})}>Import another survey</button><button onClick={() => ref.current?.focusValidation()}>Find validation errors</button><SurveyEditor ref={ref} value={template} onChange={next => {latest=next;setTemplate(next);}}/></>;
  }
  const view = render(<Host/>);
  return {...view,get latest() { return latest; }};
}
function outline() { return within(screen.getByRole('complementary',{name:'Survey structure'})); }
function selectQuestion(title:string) { fireEvent.click(outline().getByRole('button',{name:new RegExp(title)})); }
function undo() { fireEvent.click(screen.getByRole('button',{name:/^↶ Undo$/})); }
function redo() { fireEvent.click(screen.getByRole('button',{name:/^↷ Redo$/})); }

describe('authoring history', () => {
  it('groups continuous typing into one change and restores it with undo/redo', async () => {
    const user = userEvent.setup(); const host = setup();
    const input = screen.getByRole('textbox',{name:'Headline'});
    await user.clear(input); await user.type(input,'A new welcome');
    expect(host.latest.welcome.title).toBe('A new welcome');
    expect(screen.getByText('History').textContent).toContain('1');
    undo(); expect(host.latest.welcome.title).toBe(example().welcome.title);
    redo(); expect(host.latest.welcome.title).toBe('A new welcome');
  });
  it('keeps edits to different fields in separate changes', () => {
    const host = setup();
    fireEvent.change(screen.getByLabelText('Headline'),{target:{value:'New headline'}});
    fireEvent.change(screen.getByLabelText('Description'),{target:{value:'New description'}});
    undo(); expect(host.latest.welcome.description).toBe(example().welcome.description); expect(host.latest.welcome.title).toBe('New headline');
    undo(); expect(host.latest.welcome.title).toBe(example().welcome.title);
  });
  it('restores a deleted panel and all of its questions as one change', () => {
    const host = setup();
    fireEvent.click(outline().getByRole('button',{name:/One last little thought/}));
    fireEvent.click(screen.getByRole('button',{name:'Remove panel'}));
    expect(host.latest.panels).toHaveLength(2);
    undo(); expect(host.latest).toEqual(example());
    redo(); expect(host.latest.panels).toHaveLength(2);
    expect(screen.getByRole('heading',{name:'A warm welcome.'})).toBeTruthy();
  });
  it('records additions and safely handles selection when they are undone', () => {
    const host = setup(); fireEvent.click(screen.getByRole('button',{name:'+ Add a panel'}));
    expect(host.latest.panels).toHaveLength(4); expect(screen.getByLabelText('Panel title')).toBeTruthy();
    undo(); expect(host.latest.panels).toHaveLength(3); expect(screen.getByLabelText('Headline')).toBeTruthy();
    redo(); expect(host.latest.panels).toHaveLength(4);
  });
  it('undoes an external import and clears redo after making a different edit', () => {
    const host = setup();
    fireEvent.change(screen.getByLabelText('Headline'),{target:{value:'Keep this draft'}});
    fireEvent.click(screen.getByRole('button',{name:'Import another survey'}));
    expect((screen.getByLabelText('Survey title') as HTMLInputElement).value).toBe('Imported survey');
    undo(); expect(host.latest.welcome.title).toBe('Keep this draft'); expect(host.latest.id).toBe(example().id);
    redo(); expect(host.latest.id).toBe('imported-survey');
    undo(); fireEvent.change(screen.getByLabelText('Headline'),{target:{value:'Different direction'}});
    expect((screen.getByRole('button',{name:/^↷ Redo$/}) as HTMLButtonElement).disabled).toBe(true);
  });
  it('supports editor shortcuts without hijacking native undo in local palette fields', () => {
    const host = setup(); const headline = screen.getByLabelText('Headline');
    fireEvent.change(headline,{target:{value:'A change'}});
    fireEvent.keyDown(headline,{key:'z',ctrlKey:true}); expect(host.latest.welcome.title).toBe(example().welcome.title);
    fireEvent.keyDown(headline,{key:'z',metaKey:true,shiftKey:true}); expect(host.latest.welcome.title).toBe('A change');
    fireEvent.click(screen.getByRole('tab',{name:'Theme'}));
    fireEvent.keyDown(screen.getByLabelText('Colour name'),{key:'z',ctrlKey:true}); expect(host.latest.welcome.title).toBe('A change');
  });
  it('does not record changes rejected by a controlled host', () => {
    const onChange = vi.fn(); render(<SurveyEditor value={example()} onChange={onChange}/>);
    fireEvent.change(screen.getByLabelText('Headline'),{target:{value:'Not accepted'}});
    expect(onChange).toHaveBeenCalledOnce();
    expect((screen.getByRole('button',{name:/^↶ Undo$/}) as HTMLButtonElement).disabled).toBe(true);
  });
  it('keeps the two editor instances independent', () => {
    function Two() {const [a,setA] = useState(example());const [b,setB] = useState(example());return <><SurveyEditor value={a} onChange={setA}/><SurveyEditor value={b} onChange={setB}/></>;}
    render(<Two/>); const inputs = screen.getAllByLabelText('Headline');
    fireEvent.change(inputs[0],{target:{value:'First editor'}});
    const buttons = screen.getAllByRole('button',{name:/^↶ Undo$/}) as HTMLButtonElement[];
    expect(buttons[0].disabled).toBe(false); expect(buttons[1].disabled).toBe(true);
  });
});

describe('preview navigation', () => {
  it('jumps directly to a selected conditional question without answering earlier panels', () => {
    setup(); selectQuestion('What should a Pro integration include');
    expect(screen.getByRole('button',{name:'Edit preview question: What should a Pro integration include?'})).toBeTruthy();
    expect(screen.getByText('Conditional · shown for editing')).toBeTruthy();
    expect((screen.getByLabelText('Question') as HTMLTextAreaElement).value).toContain('Pro integration');
  });
  it('opens and focuses the inspector when clicking a question in the preview', () => {
    setup(); selectQuestion('What should we call you');
    fireEvent.click(screen.getByRole('button',{name:'Edit preview question: What brings you here?'}));
    const input = screen.getByLabelText('Question') as HTMLTextAreaElement;
    expect(input.value).toBe('What brings you here?'); expect(document.activeElement).toBe(input);
    expect(screen.getByLabelText('Question type')).toBeTruthy();
  });
  it('navigates welcome, authored pages and ending without triggering response submission', () => {
    const onComplete = vi.fn(); render(<SurveyEditor value={example()} onChange={() => {}} onComplete={onComplete}/>);
    fireEvent.click(screen.getByRole('button',{name:'Let’s begin'}));
    expect(screen.getByRole('button',{name:'Edit preview question: What should we call you?'})).toBeTruthy();
    fireEvent.click(outline().getByRole('button',{name:/Thank you screen/}));
    expect(screen.getByRole('heading',{name:example().ending.title})).toBeTruthy(); expect(onComplete).not.toHaveBeenCalled();
  });
  it('runs the real required-answer checks in Test flow and switches back to Design from the outline', () => {
    setup(); fireEvent.click(screen.getByRole('button',{name:'Test flow'}));
    fireEvent.click(screen.getByRole('button',{name:'Let’s begin'}));
    expect((screen.getByRole('textbox',{name:/What should we call you/}) as HTMLInputElement).disabled).toBe(false);
    fireEvent.click(screen.getByRole('button',{name:'Continue'})); expect(screen.getAllByRole('alert')).toHaveLength(2);
    selectQuestion('What should a Pro integration include');
    expect(screen.getByRole('button',{name:'Design'}).getAttribute('aria-pressed')).toBe('true');
    expect(screen.queryByRole('button',{name:'Finish survey'})).toBeNull();
  });
});

describe('actionable validation', () => {
  it('explains incomplete colour entry without committing an invalid theme', () => {
    const host = setup(); fireEvent.click(screen.getByRole('tab',{name:'Theme'}));
    const hex = screen.getByLabelText('Primary / buttons hex');
    fireEvent.change(hex,{target:{value:'#12'}});
    expect(hex.getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByText('Use a six-digit hex colour, such as #6554d9.')).toBeTruthy();
    expect(host.latest.theme.primary).toBe(example().theme.primary);
    fireEvent.change(hex,{target:{value:'#123456'}});
    expect(host.latest.theme.primary).toBe('#123456'); expect(hex.getAttribute('aria-invalid')).toBe('false');
  });
  it('links a missing question title to its inspector field and clears the issue after fixing it', () => {
    setup(); selectQuestion('What should we call you');
    fireEvent.change(screen.getByLabelText('Question'),{target:{value:''}});
    expect(screen.getByLabelText('Question').getAttribute('aria-invalid')).toBe('true');
    fireEvent.click(outline().getByRole('button',{name:/Welcome screen/}));
    fireEvent.click(screen.getByRole('button',{name:/1 issue to fix/}));
    fireEvent.click(screen.getByRole('button',{name:/Panel 1 · Question 1 · Title/}));
    expect(document.activeElement).toBe(screen.getByLabelText('Question'));
    fireEvent.change(screen.getByLabelText('Question'),{target:{value:'A proper question?'}});
    expect(screen.getByText('✓ Template is valid')).toBeTruthy();
  });
  it('identifies the duplicate option value and focuses that exact option', () => {
    setup(); selectQuestion('What brings you here');
    fireEvent.change(screen.getByLabelText('Option 2 value'),{target:{value:'design'}});
    expect(screen.getByLabelText('Option 2 value').getAttribute('aria-invalid')).toBe('true');
    fireEvent.click(outline().getByRole('button',{name:/Welcome screen/}));
    fireEvent.click(screen.getByRole('button',{name:'Find validation errors'}));
    expect(document.activeElement).toBe(screen.getByLabelText('Option 2 value'));
    expect(screen.getByRole('button',{name:/Panel 1 · Question 2 · Option 2 · Value/})).toBeTruthy();
  });
  it('opens Logic and focuses an invalid context key from the issue list', () => {
    setup(); selectQuestion('What should a Pro integration include'); fireEvent.click(screen.getByRole('tab',{name:'Logic'}));
    fireEvent.change(screen.getByLabelText('Context key'),{target:{value:''}});
    expect(screen.getByLabelText('Context key').getAttribute('aria-invalid')).toBe('true');
    fireEvent.click(outline().getByRole('button',{name:/Welcome screen/}));
    fireEvent.click(screen.getByRole('button',{name:'Find validation errors'}));
    expect(screen.getByRole('tab',{name:'Logic'}).getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(screen.getByLabelText('Context key'));
    fireEvent.change(screen.getByLabelText('Context key'),{target:{value:'plan'}});
    expect(screen.getByText('✓ Template is valid')).toBeTruthy();
  });
  it('links invalid branch targets to the branch panel and prevents Test flow until fixed', () => {
    const t = example(); t.panels[0].branches = [{when:{source:'context',key:'plan',operator:'equals',value:'pro'},target:'missing'}];
    setup(t); expect((screen.getByRole('button',{name:'Test flow'}) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button',{name:'Find validation errors'}));
    expect(document.activeElement).toBe(screen.getByLabelText('Go to panel'));
    fireEvent.change(screen.getByLabelText('Go to panel'),{target:{value:'final-thoughts'}});
    expect((screen.getByRole('button',{name:'Test flow'}) as HTMLButtonElement).disabled).toBe(false);
  });
});

describe('portable validation diagnostics', () => {
  it('keeps paths for nested condition references and duplicate option values', () => {
    const t = example(); t.panels[0].questions[1].options![1].value = 'design';
    t.panels[2].questions[1].visibleWhen = {all:[{source:'answer',key:'not-a-question',operator:'exists'}]};
    const issues = getTemplateIssues(t);
    expect(issues.some(i => JSON.stringify(i.path) === JSON.stringify(['panels',0,'questions',1,'options',1,'value']))).toBe(true);
    expect(issues.some(i => JSON.stringify(i.path) === JSON.stringify(['panels',2,'questions',1,'visibleWhen','all',0,'key']))).toBe(true);
  });
  it('returns precise paths for malformed simple and nested conditions', () => {
    const t = example(); t.panels[2].questions[1].visibleWhen = {all:[{source:'context',key:'',operator:'equals',value:'pro'}]};
    expect(getTemplateIssues(t)).toContainEqual({path:['panels',2,'questions',1,'visibleWhen','all',0,'key'],message:'Use a key such as plan or flags.member.'});
  });
  it('formats import errors without dumping schema internals', () => {
    expect(getTemplateIssues('{oops}')[0].message).toContain('not valid JSON');
    expect(describeTemplatePath(['panels',1,'questions',2,'options',0,'value'])).toBe('Panel 2 · Question 3 · Option 1 · Value');
    expect(getTemplateIssues(JSON.stringify(example()))).toEqual([]);
    expect(() => parseTemplate(example())).not.toThrow();
  });
});
