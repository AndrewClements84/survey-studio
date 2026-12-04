import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { SurveyEditor } from '../src/editor';
import { exampleTemplate } from '../src/core/example';
import { parseTemplate } from '../src';
afterEach(cleanup);
describe('embeddable editor', () => {
  it('saves custom colours in valid portable JSON and updates the live preview', () => {
    let latest = structuredClone(exampleTemplate);
    function Host() { const [t,set] = useState(latest); return <SurveyEditor value={t} onChange={next => {latest = next;set(next);}}/>; }
    const {container} = render(<Host/>);
    fireEvent.click(screen.getByRole('tab',{name:'Theme'}));
    fireEvent.change(screen.getByRole('textbox',{name:'Primary / buttons hex'}),{target:{value:'#112233'}});
    expect(latest.theme.primary).toBe('#112233');
    expect((container.querySelector('.ss-player') as HTMLElement).style.getPropertyValue('--ss-primary')).toBe('#112233');
    fireEvent.change(screen.getByLabelText('Colour name'),{target:{value:'Ocean'}});
    fireEvent.change(screen.getByRole('textbox',{name:'Custom colour hex'}),{target:{value:'#123abc'}});
    fireEvent.click(screen.getByRole('button',{name:'+ Save to palette'}));
    expect(parseTemplate(JSON.stringify(latest)).theme.swatches).toContainEqual({name:'Ocean',value:'#123abc'});
  });
  it('edits a question and changes the panel page size', () => {
    let latest = structuredClone(exampleTemplate);
    function Host() { const [t,set] = useState(latest); return <SurveyEditor value={t} onChange={next => {latest=next;set(next);}}/>; }
    render(<Host/>);
    fireEvent.click(screen.getByRole('button',{name:/What should we call you/}));
    fireEvent.change(screen.getByLabelText('Question'),{target:{value:'Your first name?'}});
    expect(latest.panels[0].questions[0].title).toBe('Your first name?');
    fireEvent.click(within(screen.getByRole('complementary',{name:'Survey structure'})).getByRole('button',{name:/First, a little about you/}));
    fireEvent.change(screen.getByLabelText('Questions per page'),{target:{value:'1'}});
    expect(latest.panels[0].questionsPerPage).toBe(1);
    expect(() => parseTemplate(latest)).not.toThrow();
  });
});
