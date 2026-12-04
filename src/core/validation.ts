import { z } from 'zod';
import { parseTemplate } from './schema';

export type TemplatePath = (string | number)[];
export interface TemplateIssue { path: TemplatePath; message: string }

function at(value: unknown, path: PropertyKey[]): unknown {
  return path.reduce<unknown>((v,key) => v && typeof v === 'object' && Object.hasOwn(v,key) ? (v as Record<PropertyKey,unknown>)[key] : undefined, value);
}

/** Human-readable issues retain exact paths for visual editors and host applications. */
export function getTemplateIssues(input: unknown): TemplateIssue[] {
  try { parseTemplate(input); return []; } catch (error) {
    if (!(error instanceof z.ZodError)) return [{path:[],message:error instanceof SyntaxError ? 'This is not valid JSON. Check commas, brackets and quotation marks.' : error instanceof Error ? error.message : 'This template could not be read.'}];
    let value: unknown = input;
    if (typeof input === 'string') { try { value = JSON.parse(input); } catch { /* parseTemplate already checked JSON. */ } }
    const issues: TemplateIssue[] = [];
    function visit(issue: z.core.$ZodIssue, prefix: PropertyKey[] = []) {
      const location = [...prefix,...issue.path];
      if (issue.code === 'invalid_union') {
        const node = at(value,location);
        if (node && typeof node === 'object' && !Array.isArray(node)) {
          const branch = 'source' in node ? 0 : 'all' in node ? 1 : 'any' in node ? 2 : 'not' in node ? 3 : -1;
          if (branch >= 0 && issue.errors[branch]) {
            issue.errors[branch].forEach(child => visit(child,location));
            return;
          }
        }
        issues.push({path:location as TemplatePath,message:location.at(-1) === 'value' ? 'Use a text, number, boolean or null comparison value.' : 'Choose a valid condition source, key and comparison.'});
        return;
      }
      const path = location.filter((p): p is string|number => typeof p === 'string' || typeof p === 'number');
      let message = issue.message;
      if (issue.code === 'too_small' && issue.origin === 'string') message = 'Enter a value for this field.';
      if (issue.code === 'too_big' && issue.origin === 'string') message = `Use ${issue.maximum} characters or fewer.`;
      if (issue.code === 'invalid_value') message = path[0] === 'schemaVersion' ? 'This template version is not supported.' : 'Choose one of the supported options.';
      issues.push({path,message});
    }
    error.issues.forEach(issue => visit(issue));
    return issues.filter((issue,i,list) => list.findIndex(other => JSON.stringify(other) === JSON.stringify(issue)) === i);
  }
}

export function describeTemplatePath(path: TemplatePath): string {
  const names: Record<string,string> = { title:'Title',description:'Description',button:'Button label',type:'Question type',id:'Identifier',questionsPerPage:'Questions per page',visibleWhen:'Visibility condition',when:'Condition',source:'Value source',key:'Context key / question',operator:'Comparison',value:'Value',label:'Option label',options:'Answer options',target:'Go to panel',primary:'Primary colour',onPrimary:'Button text colour',swatches:'Saved colours',radius:'Corner radius',motion:'Transition',placeholder:'Placeholder' };
  const parts: string[] = [];
  for (let i=0;i<path.length;i++) {
    const key = path[i];
    if (typeof key === 'number') continue;
    if (key === 'panels' || key === 'questions' || key === 'branches' || key === 'options' || key === 'swatches') {
      const number = typeof path[i+1] === 'number' ? Number(path[++i])+1 : undefined;
      const label = {panels:'Panel',questions:'Question',branches:'Branch',options:'Option',swatches:'Saved colour'}[key];
      parts.push(number ? `${label} ${number}` : names[key] ?? key);
    } else if (key === 'welcome') parts.push('Welcome screen');
    else if (key === 'ending') parts.push('Thank-you screen');
    else if (key === 'theme') parts.push('Theme');
    else parts.push(names[key] ?? key);
  }
  return parts.join(' · ') || 'Template';
}
