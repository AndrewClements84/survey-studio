import { Children, cloneElement, createContext, isValidElement, useContext, useId, type ReactElement, type ReactNode } from 'react';
import type { TemplateIssue, TemplatePath } from '../core/validation';

const context = createContext<{issues:TemplateIssue[];prefix:TemplatePath}>({issues:[],prefix:[]});
export function ValidationScope({issues,prefix,children}:{issues?:TemplateIssue[];prefix?:TemplatePath;children:ReactNode}) {
  const parent = useContext(context);
  return <context.Provider value={{issues:issues ?? parent.issues,prefix:prefix ?? parent.prefix}}>{children}</context.Provider>;
}
const fields:Record<string,string> = {'Headline':'title','Description':'description','Button label':'button','Panel title':'title','Questions per page':'questionsPerPage','Question type':'type','Question':'title','Supporting text':'description','Placeholder':'placeholder','Corner radius':'radius','Transition':'motion','Context key':'key','Value from':'source','Comparison':'operator','Value type':'value','Matches value':'value','Go to panel':'target'};
export function useFieldValidation(name?:string,path?:TemplatePath) {
  const state = useContext(context);
  const location = path ?? (name ? [...state.prefix,name] : undefined);
  const key = location ? JSON.stringify(location) : undefined;
  const messages = location ? state.issues.filter(i => JSON.stringify(i.path) === key).map(i => i.message) : [];
  return {path:location,key,messages};
}
export function Field({label,children,name,path}:{label:string;children:ReactNode;name?:string;path?:TemplatePath}) {
  const {key,messages} = useFieldValidation(name ?? fields[label],path);
  const id = useId();
  return <label className={`ss-field ${messages.length ? 'ss-field-invalid' : ''}`} data-field-path={key}>
    <span>{label}</span>
    {Children.map(children,child => {
      if (!isValidElement(child) || !['input','select','textarea'].includes(String(child.type))) return child;
      const control = child as ReactElement<Record<string,unknown>>;
      return cloneElement(control,{'aria-label':control.props['aria-label'] ?? label,'aria-invalid':messages.length ? true : undefined,'aria-describedby':[control.props['aria-describedby'],messages.length ? id : undefined].filter(Boolean).join(' ') || undefined,'data-field-path':key});
    })}
    {!!messages.length && <span id={id} className="ss-field-error">{messages.join(' ')}</span>}
  </label>;
}
export function FieldErrors({name,path}:{name?:string;path?:TemplatePath}) {
  const {messages} = useFieldValidation(name,path);
  return messages.length ? <p className="ss-field-error">{messages.join(' ')}</p> : null;
}
