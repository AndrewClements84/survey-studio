import { describe, expect, it } from 'vitest';
import { createSubmission, getFlow, matches, parseTemplate, contrastRatio, type Answers, type Condition } from '../src';
import { exampleTemplate } from '../src/core/example';

const template = () => structuredClone(exampleTemplate);
const completeAnswers: Answers = {name:'Alex',role:'development',interests:['feedback'],framework:'react',rating:5,comments:'Lovely'};
describe('portable template boundary', () => {
  it('round-trips the demo including custom palettes and conditions', () => {
    const t = template(); t.theme.swatches.push({name:'My brand',value:'#123456'});
    expect(parseTemplate(JSON.stringify(t))).toEqual(t);
  });
  it('rejects duplicate question identifiers', () => {
    const t = template(); t.panels[1].questions[0].id = 'name'; expect(() => parseTemplate(t)).toThrow(/Duplicate/);
  });
  it('rejects backwards, cyclic, or missing branch targets', () => {
    for (const target of ['hello','missing-panel']) { const t = template(); t.panels[1].branches = [{target,when:{source:'context',key:'plan',operator:'equals',value:'pro'}}]; expect(() => parseTemplate(t)).toThrow(/later/); }
  });
  it('rejects conditions that depend on later answers', () => {
    const t = template(); t.panels[0].questions[0].visibleWhen = {source:'answer',key:'rating',operator:'equals',value:5}; expect(() => parseTemplate(t)).toThrow(/earlier/);
  });
  it('rejects choice questions with duplicate values', () => {
    const t = template(); t.panels[0].questions[1].options![1].value = 'design'; expect(() => parseTemplate(t)).toThrow(/unique/);
  });
  it('rejects unsupported schema versions and unsafe colours', () => {
    expect(() => parseTemplate({...template(),schemaVersion:2})).toThrow();
    expect(() => parseTemplate({...template(),theme:{...template().theme,primary:'url(https://example.com)'}})).toThrow();
  });
  it('bounds deeply nested and oversized imports before parsing', () => {
    let nested: unknown = {}; for(let i=0;i<40;i++) nested = {child:nested};
    expect(() => parseTemplate(nested)).toThrow(/deeply/);
    expect(() => parseTemplate(' '.repeat(1_000_001))).toThrow(/1 MB/);
  });
  it('rejects reserved context keys and object keys', () => {
    expect(() => parseTemplate('{"__proto__":{}}')).toThrow(/Reserved/);
    const t = template(); t.panels[0].visibleWhen = {source:'context',key:'constructor.name',operator:'exists'}; expect(() => parseTemplate(t)).toThrow();
  });
});
describe('condition evaluation and journeys', () => {
  it('supports composite conditions, typed values, and nested parent flags', () => {
    const condition: Condition = {all:[{source:'context',key:'flags.member',operator:'equals',value:true},{any:[{source:'answer',key:'rating',operator:'equals',value:5},{not:{source:'answer',key:'role',operator:'equals',value:'design'}}]}]};
    expect(matches(condition,{rating:5},{flags:{member:true}})).toBe(true);
    expect(matches(condition,{rating:5},{flags:{member:'true'}})).toBe(false);
  });
  it('does not treat a missing answer as a negative match', () => {
    expect(matches({source:'answer',key:'absent',operator:'notEquals',value:'yes'},{},{})).toBe(false);
  });
  it('handles explicit null, zero and false values without truthiness errors', () => {
    expect(matches({source:'context',key:'value',operator:'equals',value:null},{},{value:null})).toBe(true);
    expect(matches({source:'context',key:'value',operator:'exists'},{},{value:false})).toBe(true);
    expect(matches({source:'context',key:'value',operator:'equals',value:0},{},{value:0})).toBe(true);
  });
  it('does not read inherited context properties', () => {
    expect(matches({source:'context',key:'plan',operator:'equals',value:'pro'},{},Object.create({plan:'pro'}))).toBe(false);
  });
  it('paginates visible questions at the configured panel size', () => {
    const t = template(); t.panels[0].questionsPerPage = 1;
    expect(getFlow(t,{}).pages.filter(p => p.panelId === 'hello').map(p => p.questions.length)).toEqual([1,1]);
  });
  it('removes hidden answers and cascading stale dependencies', () => {
    const t = template(); t.panels[2].questions.push({id:'followup',type:'text',title:'Follow up',description:'',required:false,visibleWhen:{source:'answer',key:'other-use',operator:'exists'}});
    const flow = getFlow(t,{...completeAnswers,'other-use':'A quiz',followup:'Stale',role:'design'});
    expect(flow.answers).not.toHaveProperty('other-use'); expect(flow.answers).not.toHaveProperty('followup'); expect(flow.answers).not.toHaveProperty('framework');
  });
  it('updates visibility when the host context changes', () => {
    const raw = {...completeAnswers,'pro-feedback':'SSO please'};
    expect(getFlow(template(),raw,{plan:'pro'}).answers).toHaveProperty('pro-feedback');
    expect(getFlow(template(),raw,{plan:'free'}).answers).not.toHaveProperty('pro-feedback');
  });
  it('skips panels with forward branches and excludes their answers', () => {
    const t = template(); t.panels[0].branches = [{target:'final-thoughts',when:{source:'answer',key:'role',operator:'equals',value:'development'}}];
    const flow = getFlow(parseTemplate(t),completeAnswers);
    expect(flow.pages.every(p => p.panelId !== 'experience')).toBe(true); expect(flow.answers).not.toHaveProperty('interests');
  });
  it('uses the first matching branch', () => {
    const t = template(); const when: Condition = {source:'context',key:'plan',operator:'equals',value:'pro'};
    t.panels[0].branches = [{when:structuredClone(when),target:'experience'},{when:structuredClone(when),target:'final-thoughts'}];
    expect(getFlow(t,completeAnswers,{plan:'pro'}).pages.some(p => p.panelId === 'experience')).toBe(true);
  });
  it('refuses to complete missing required answers', () => { expect(() => createSubmission(template(),{})).toThrow(/name/); });
  it('validates required conditional answers only when visible', () => {
    expect(() => createSubmission(template(),completeAnswers)).not.toThrow();
    expect(() => createSubmission(template(),{...completeAnswers,interests:['other']})).toThrow(/other-use/);
  });
  it('excludes unknown answers and parent context from submission', () => {
    const result = createSubmission(template(),{...completeAnswers,unknown:'no'},{plan:'free',private:'secret'});
    expect(result.answers).not.toHaveProperty('unknown'); expect(result).not.toHaveProperty('context'); expect(result.completedAt).toMatch(/^\d{4}-/);
  });
  it('rejects whitespace-only required text and invalid choice values', () => {
    expect(() => createSubmission(template(),{...completeAnswers,name:'   '})).toThrow(/name/);
    expect(() => createSubmission(template(),{...completeAnswers,interests:['invented']})).toThrow(/interests/);
  });
  it('calculates known contrast endpoints', () => {
    expect(contrastRatio('#000000','#ffffff')).toBe(21); expect(contrastRatio('#ffffff','#ffffff')).toBe(1);
  });
});
