import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, waitFor, within } from '@testing-library/react';
import '../src/embed';
import type { SurveyStudioElement } from '../src/embed';
import { exampleTemplate } from '../src/core/example';
import type { SurveyTemplate } from '../src';
afterEach(async () => { await act(async () => { document.querySelectorAll('survey-studio').forEach(node => node.remove()); }); });
function definition(): SurveyTemplate {
  const t = structuredClone(exampleTemplate);
  t.panels = [{id:'only',title:'A quick thought',description:'',questionsPerPage:2,questions:[{id:'bonus',type:'text',title:'Bonus detail',description:'',required:false,visibleWhen:{source:'context',key:'plan',operator:'equals',value:'pro'}}]}];
  return t;
}
async function mount() {
  const el = document.createElement('survey-studio') as SurveyStudioElement;
  el.template = definition(); el.context = {plan:'pro'};
  await act(async () => { document.body.append(el); });
  return el;
}
describe('standalone custom element contract', () => {
  it('renders in a shadow root and updates host context without resetting the survey', async () => {
    const el = await mount(); const ui = within(el.shadowRoot! as unknown as HTMLElement);
    await act(async () => { fireEvent.click(ui.getByRole('button',{name:'Let’s begin'})); });
    expect(ui.getByRole('textbox',{name:'Bonus detail'})).toBeTruthy();
    await act(async () => { el.setContext({plan:'free'}); });
    expect(ui.queryByRole('textbox',{name:'Bonus detail'})).toBeNull();
    expect(ui.queryByRole('button',{name:'Let’s begin'})).toBeNull();
    const copy = el.template!; copy.title = 'Mutated copy'; expect(el.template!.title).not.toBe('Mutated copy');
  });
  it('awaits an async persistence hook before emitting completion', async () => {
    const el = await mount(); const complete = vi.fn(); el.addEventListener('survey-complete',complete);
    let resolve!: () => void;
    el.onSubmit = () => new Promise<void>(r => {resolve = r;});
    const ui = within(el.shadowRoot! as unknown as HTMLElement);
    await act(async () => { fireEvent.click(ui.getByRole('button',{name:'Let’s begin'})); });
    await act(async () => { fireEvent.click(ui.getByRole('button',{name:'Finish survey'})); });
    expect(complete).not.toHaveBeenCalled();
    await act(async () => { resolve(); });
    expect(complete).toHaveBeenCalledOnce();
    expect((complete.mock.calls[0][0] as CustomEvent).detail.surveyId).toBe(exampleTemplate.id);
  });
  it('reports invalid templates without replacing the working definition', async () => {
    const el = await mount(); const errors = vi.fn(); el.addEventListener('survey-error',errors);
    expect(() => { el.template = {schemaVersion:99}; }).toThrow(); expect(errors).toHaveBeenCalledOnce(); expect(el.template!.schemaVersion).toBe(1);
  });
  it('can disconnect, reconnect, and switch to an embedded editor', async () => {
    const el = await mount();
    await act(async () => { el.remove(); });
    await act(async () => { el.setAttribute('mode','editor'); document.body.append(el); });
    await waitFor(() => expect(el.shadowRoot!.querySelector('.ss-editor')).toBeTruthy());
  });
});
