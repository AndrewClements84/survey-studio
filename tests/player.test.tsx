import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SurveyPlayer } from '../src/react';
import { exampleTemplate } from '../src/core/example';
import type { SurveyTemplate } from '../src';
afterEach(cleanup);
function small(): SurveyTemplate {
  const t = structuredClone(exampleTemplate);
  t.panels = [{id:'start',title:'Tell us',description:'A quick check',questionsPerPage:2,questions:[
    {id:'name',type:'text',title:'Your name',description:'',required:true},
    {id:'wants',type:'radio',title:'More detail?',description:'',required:true,options:[{value:'yes',label:'Yes'},{value:'no',label:'No'}]},
    {id:'detail',type:'text',title:'Your detail',description:'',required:true,visibleWhen:{source:'answer',key:'wants',operator:'equals',value:'yes'}},
    {id:'pro',type:'text',title:'Pro detail',description:'',required:false,visibleWhen:{source:'context',key:'plan',operator:'equals',value:'pro'}},
  ]}];
  return t;
}
describe('survey player', () => {
  it('validates, follows a conditional page, and returns only visible answers', async () => {
    const user = userEvent.setup(); const complete = vi.fn();
    render(<SurveyPlayer template={small()} onComplete={complete}/>);
    await user.click(screen.getByRole('button',{name:'Let’s begin'}));
    await user.click(screen.getByRole('button',{name:'Finish survey'}));
    expect(screen.getAllByRole('alert')).toHaveLength(2);
    await user.type(screen.getByRole('textbox',{name:/Your name/}),'Alex');
    await user.click(screen.getByRole('radio',{name:'Yes'}));
    await user.click(screen.getByRole('button',{name:'Continue'}));
    await user.type(screen.getByRole('textbox',{name:/Your detail/}),'A lovely tool');
    await user.click(screen.getByRole('button',{name:'Back'}));
    await user.click(screen.getByRole('radio',{name:'No'}));
    await user.click(screen.getByRole('button',{name:'Finish survey'}));
    await waitFor(() => expect(complete).toHaveBeenCalledOnce());
    expect(complete.mock.calls[0][0].answers).toEqual({name:'Alex',wants:'no'});
    expect(screen.getByRole('heading',{name:small().ending.title})).toBeTruthy();
  });
  it('waits for async persistence and allows retry after failure', async () => {
    const user = userEvent.setup(); let reject!: (error: Error) => void;
    const callback = vi.fn().mockImplementationOnce(() => new Promise((_,r) => {reject = r;})).mockResolvedValueOnce(undefined);
    render(<SurveyPlayer template={small()} initialAnswers={{name:'Alex',wants:'no'}} onComplete={callback}/>);
    await user.click(screen.getByRole('button',{name:'Let’s begin'}));
    await user.click(screen.getByRole('button',{name:'Finish survey'}));
    expect((screen.getByRole('button',{name:'Submitting…'}) as HTMLButtonElement).disabled).toBe(true);
    reject(new Error('Please retry'));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Please retry'));
    await user.click(screen.getByRole('button',{name:'Finish survey'}));
    await waitFor(() => expect(screen.getByRole('heading',{name:small().ending.title})).toBeTruthy());
    expect(callback).toHaveBeenCalledTimes(2);
  });
  it('recomputes visibility and prunes answers when parent context changes', async () => {
    const user = userEvent.setup(); const changed = vi.fn(); const t = small(); t.panels[0].questionsPerPage = 10;
    const view = render(<SurveyPlayer template={t} context={{plan:'pro'}} onChange={changed}/>);
    await user.click(screen.getByRole('button',{name:'Let’s begin'}));
    await user.type(screen.getByRole('textbox',{name:'Pro detail'}),'A bonus');
    view.rerender(<SurveyPlayer template={t} context={{plan:'free'}} onChange={changed}/>);
    await waitFor(() => expect(screen.queryByRole('textbox',{name:'Pro detail'})).toBeNull());
    expect(changed.mock.lastCall?.[0]).not.toHaveProperty('pro');
    view.rerender(<SurveyPlayer template={t} context={{plan:'pro'}} onChange={changed}/>);
    await waitFor(() => expect((screen.getByRole('textbox',{name:'Pro detail'}) as HTMLInputElement).value).toBe(''));
  });
  it('clears answers when starting again', async () => {
    const user = userEvent.setup(); render(<SurveyPlayer template={small()} initialAnswers={{name:'Alex',wants:'no'}}/>);
    await user.click(screen.getByRole('button',{name:'Let’s begin'})); await user.click(screen.getByRole('button',{name:'Finish survey'}));
    await user.click(await screen.findByRole('button',{name:'Start again'})); await user.click(screen.getByRole('button',{name:'Let’s begin'}));
    expect((screen.getByRole('textbox',{name:/Your name/}) as HTMLInputElement).value).toBe('');
  });
  it('renders text literally rather than executing imported HTML', async () => {
    const t = small(); t.welcome.title = '<img src=x onerror=alert(1)>';
    const {container} = render(<SurveyPlayer template={t}/>);
    expect(screen.getByRole('heading',{name:t.welcome.title})).toBeTruthy(); expect(container.querySelector('img')).toBeNull();
  });
});
