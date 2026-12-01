import { createRoot, type Root } from 'react-dom/client';
import { SurveyPlayer } from '../react/SurveyPlayer';
import { SurveyEditor } from '../editor/SurveyEditor';
import { parseTemplate, type Context, type SurveyTemplate } from '../core/schema';
import css from '../styles.css?inline';
import type { Submission } from '../core/engine';

/** Load once, then set .template and .context from your application. No fetch or submission endpoint is assumed. */
export class SurveyStudioElement extends HTMLElement {
  static observedAttributes = ['mode'];
  private reactRoot?: Root;
  private definition?: SurveyTemplate;
  private environment: Context = {};
  private mount: HTMLDivElement;
  private revision = 0;
  /** Optional persistence hook. A rejection keeps the survey open for retry. */
  onSubmit?: (submission: Submission) => void | Promise<void>;
  constructor() {
    super();
    const shadow = this.attachShadow({ mode:'open' });
    const style = document.createElement('style'); style.textContent = css;
    this.mount = document.createElement('div'); shadow.append(style, this.mount);
  }
  set template(value: unknown) {
    try { this.definition = parseTemplate(value); this.revision++; this.render(); }
    catch (error) { this.dispatchEvent(new CustomEvent('survey-error', { detail: { message:error instanceof Error ? error.message : 'Invalid template' }, bubbles:true, composed:true })); throw error; }
  }
  get template(): SurveyTemplate | undefined { return this.definition ? structuredClone(this.definition) : undefined; }
  set context(value: Context) { this.environment = structuredClone(value); this.render(); }
  get context(): Context { return structuredClone(this.environment); }
  setContext(value: Context) { this.context = { ...this.environment, ...value }; }
  connectedCallback() { this.render(); }
  disconnectedCallback() { this.reactRoot?.unmount(); this.reactRoot = undefined; }
  attributeChangedCallback() { this.render(); }
  private render() {
    if (!this.isConnected || !this.definition) return;
    this.reactRoot ??= createRoot(this.mount);
    this.reactRoot.render(this.getAttribute('mode') === 'editor' ? <SurveyEditor value={this.definition} context={this.environment} onChange={template => { this.definition = template; this.render(); this.dispatchEvent(new CustomEvent('template-change', { detail: structuredClone(template), bubbles:true, composed:true })); }}/> : <SurveyPlayer key={this.revision} template={this.definition} context={this.environment} onChange={answers => this.dispatchEvent(new CustomEvent('survey-change', { detail:answers, bubbles:true, composed:true }))} onComplete={async submission => { await this.onSubmit?.(submission); this.dispatchEvent(new CustomEvent('survey-complete', { detail:submission, bubbles:true, composed:true })); }}/>);
  }
}
if (!customElements.get('survey-studio')) customElements.define('survey-studio', SurveyStudioElement);
