import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import type { SurveyTemplate } from '../core/schema';

interface Step { template: SurveyTemplate; label: string }
interface Edit { label: string; group?: string }
interface Pending { json: string; edit?: Edit; direction?: 'undo'|'redo' }
const limit = 50;

/** Controlled values are recorded only after the host accepts them. */
export function useTemplateHistory(value: SurveyTemplate, onChange: (value: SurveyTemplate) => void) {
  const json = JSON.stringify(value);
  const state = useRef({json,template:structuredClone(value),past:[] as Step[],future:[] as Step[],group:undefined as string|undefined,time:0});
  const pending = useRef<Pending|undefined>(undefined);
  const callback = useRef(onChange); callback.current = onChange;
  const [,refresh] = useState(0);
  useLayoutEffect(() => {
    const h = state.current;
    if (json === h.json) return;
    const accepted = pending.current?.json === json ? pending.current : undefined;
    if (accepted?.direction) {
      const source = accepted.direction === 'undo' ? h.past : h.future;
      const destination = accepted.direction === 'undo' ? h.future : h.past;
      const step = source.pop();
      if (step) destination.push({template:h.template,label:step.label});
      h.group = undefined;
    } else {
      const edit = accepted?.edit ?? {label:'Import or replace template'};
      const now = Date.now();
      if (!(edit.group && edit.group === h.group && now-h.time < 1000 && h.past.length && !h.future.length)) {
        h.past.push({template:h.template,label:edit.label});
        if (h.past.length > limit) h.past.shift();
      }
      h.group = edit.group; h.time = now; h.future = [];
    }
    h.template = structuredClone(value); h.json = json; pending.current = undefined;
    refresh(n => n+1);
  },[json,value]);
  const commit = useCallback((next: SurveyTemplate, edit: Edit) => {
    const nextJSON = JSON.stringify(next);
    if (nextJSON === state.current.json) return;
    pending.current = {json:nextJSON,edit}; callback.current(next);
  },[]);
  const travel = useCallback((direction:'undo'|'redo') => {
    const h = state.current;
    const step = (direction === 'undo' ? h.past : h.future).at(-1);
    if (!step) return;
    pending.current = {json:JSON.stringify(step.template),direction};
    callback.current(structuredClone(step.template));
  },[]);
  const undo = useCallback(() => travel('undo'),[travel]);
  const redo = useCallback(() => travel('redo'),[travel]);
  const breakGroup = useCallback(() => { state.current.group = undefined; },[]);
  return {commit,undo,redo,breakGroup,canUndo:!!state.current.past.length,canRedo:!!state.current.future.length,undoLabel:state.current.past.at(-1)?.label,redoLabel:state.current.future.at(-1)?.label,labels:state.current.past.map(s => s.label),redoCount:state.current.future.length};
}
