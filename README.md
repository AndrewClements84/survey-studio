![Survey Studio — Let curiosity lead](public/brand/repository-banner.svg)

# Survey Studio

Beautiful, embeddable surveys and a visual editor. Thoughtful defaults, portable JSON templates, adaptive flows, and colours that feel like your brand.

**Alpha · authoring increment.** The code builds and runs locally. The npm package is not published yet; install from a local package tarball or use the self-hosted script build. API and template shape may change before v1.

## Try the studio

Requires Node.js 22.12 or newer.

```sh
git clone https://github.com/AndrewClements84/survey-studio.git
cd survey-studio
npm ci
npm run dev
```

Open the printed local URL. Edit the welcome screen, questions, panels, or ending. Use **Theme** for colour pickers, hex inputs, named swatches, four presets, per-question overrides, corners, and transition settings. Use **Logic** on a question or panel to add a condition or forward branch. Use **Design** to inspect any question or panel, including conditional ones. Choose **Test flow** to try the real branching and required-answer checks. Toggle **Pro** above the preview to supply a parent context value during testing.

**Undo** and **Redo** cover visual edits, deletions, reordering and imported/replaced templates. Continuous typing in one field is grouped; leaving a field ends that group. Open **History** to see recent changes. Up to 50 changes are kept for the current editor session; reloading starts a new history. Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z work while focus is inside the editor (Ctrl+Y also redoes). Local palette-name fields and Test flow inputs keep native text undo.

Selecting an outline item jumps to its authored preview page. Click a preview question or panel heading to open and focus its settings. Conditional questions remain visible in Design with a clear label; they follow conditions in Test flow.

Invalid fields have inline messages. Open the issue summary to jump directly to the right field or condition. Exporting an invalid draft opens the first issue; Test flow is unavailable until the template is valid.

Valid template drafts autosave to this browser. **Export template** downloads JSON, **Import** loads it again, and **JSON** opens the validated code editor. Preview responses remain in memory and are available through **View last response** after completion. No backend or telemetry is configured.

## Included now

- Editable welcome and thank-you screens, panels and questions per page.
- Short/long text, radio choices, dropdowns, checkboxes and 1–5 ratings.
- Required answers, conditional visibility and forward panel branches.
- Context supplied by the embedding application, separate from answers.
- Reordering that preserves condition dependencies, with undo/redo and visible history.
- Design preview navigation, click-to-inspect, and a separate Test flow mode.
- Inline validation and an issue summary that focuses the field needing attention.
- Global colour tokens, named custom swatches and per-question colour overrides.
- Fade, slide and instant transitions, respecting reduced-motion preferences.
- Responsive preview, semantic form controls and keyboard navigation.
- React player/editor and a script-tag custom element with isolated CSS.
- Versioned JSON parsing and tests covering logic, player, editor and embed lifecycle.

## Use with React

Build a local package, then install the `.tgz` path in your consuming application:

```sh
npm run build
npm pack
# In the consuming application:
npm install /path/to/andrewclements84-survey-studio-0.1.0-alpha.2.tgz
```

```tsx
import { parseTemplate } from '@andrewclements84/survey-studio';
import { SurveyPlayer } from '@andrewclements84/survey-studio/react';
import '@andrewclements84/survey-studio/styles.css';
import definition from './survey.json';

const template = parseTemplate(definition);

<SurveyPlayer
  template={template}
  context={{ plan: 'pro', flags: { member: true } }}
  onChange={answers => console.log(answers)}
  onComplete={async submission => {
    const response = await fetch('/api/responses', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(submission),
    });
    if (!response.ok) throw new Error('Could not save. Please try again.');
  }}
/>
```

Completion waits for `onComplete`. Reject to show a retryable error; resolve to show the ending screen. `initialAnswers` is supported for prefill at mount. Change a React `key` when replacing the survey or resetting its answer state. Returned submissions contain `schemaVersion`, `surveyId`, sanitised `answers`, and `completedAt`; they omit hidden answers and parent context.

The editor is controlled and embeddable too:

```tsx
import { SurveyEditor } from '@andrewclements84/survey-studio/editor';

const [template, setTemplate] = useState(() => parseTemplate(definition));
<SurveyEditor value={template} onChange={setTemplate} context={{ plan: 'free' }} />
// Validate with parseTemplate(template) before storing or publishing a draft.
```

`SurveyEditor` includes its outline, inspector, history controls, Design preview and Test flow. External changes to `value`, such as JSON imports, are recorded as a single undoable replacement. Only changes accepted by the controlled host are added to history. A forwarded ref exposes `undo()`, `redo()` and `focusValidation()` through the exported `SurveyEditorHandle` type.

For validation outside the editor, import `getTemplateIssues(input)` and `describeTemplatePath(path)` from the core entry point. Issues contain a human-readable `message` and an exact `path`, such as `["panels", 1, "questions", 0, "options", 2, "value"]`. `parseTemplate` still rejects invalid definitions at the boundary. Keep the draft in your own state and choose when and where to save it. Import the same stylesheet as the player. Neither component requires a Tailwind build.

## Use with a script tag

Build, then host `dist/embed/survey-studio.js` on your own site:

```html
<survey-studio id="feedback"></survey-studio>
<script src="/assets/survey-studio.js"></script>
<script type="module">
  const survey = document.querySelector('#feedback');
  const response = await fetch('/templates/feedback.json');
  if (!response.ok) throw new Error('Template unavailable');
  survey.template = await response.json();
  survey.context = { plan: 'free', flags: { member: true } };
  // Later, update values from your application:
  survey.setContext({ plan: 'pro' });

  survey.onSubmit = async submission => {
    const saved = await fetch('/api/responses', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(submission),
    });
    if (!saved.ok) throw new Error('Could not save. Please try again.');
  };
  survey.addEventListener('survey-complete', event => console.log(event.detail));
</script>
```

The script includes React, the player, editor and styles; the host needs no framework. It registers `<survey-studio>` once and renders inside a Shadow Root. Set `mode="editor"` for the visual editor and listen to `template-change`. `context` replaces all parent values; `setContext` shallow-merges top-level keys. Setting a new `template` validates it and resets a player; updating context recomputes the active flow without resetting it.

| Event | Detail |
| --- | --- |
| `survey-change` | Current visible answers |
| `survey-complete` | Validated submission, after `onSubmit` resolves |
| `template-change` | Updated draft template from editor mode |
| `survey-error` | `{ message }` when a template setter rejects invalid data |

Events bubble and cross the Shadow DOM boundary. Without an `onSubmit` hook, completion produces an event only and stores nothing. The getter returns a copy of the template; edit that copy and reassign it or use the editor.

Run `npm run build:lib`, then visit `/examples/embed.html` through the Vite server for a working framework-free integration. See [the React example](examples/react.tsx) too.

## Conditions and JSON

```json
{
  "source": "context",
  "key": "flags.member",
  "operator": "equals",
  "value": true
}
```

Use `source: "answer"` with a stable question ID to refer to an earlier answer. Supported operators are `equals`, `notEquals`, `contains`, and `exists`. Text, number, boolean and null values remain typed. Missing values do not satisfy comparisons, including `notEquals`. Composite `{ "all": [...] }`, `{ "any": [...] }`, and `{ "not": ... }` conditions run and round-trip; the visual editor currently builds simple conditions, while composite rules are edited in JSON.

Panels accept `visibleWhen` and ordered `branches: [{ when, target }]`. The first matching branch wins. Targets must be later panels, and answer conditions must refer to earlier questions. These constraints prevent cycles. Hidden or skipped answers are removed, including dependent answers, and visible questions are repaginated.

Colours are six-digit hex values. Theme tokens include primary, surface, background, text, supporting text, borders, selected background, on-primary text, focus and error. `swatches` holds named custom colours; `colours` on a question can override primary, surface and text. The editor displays button contrast guidance. Full templates are demonstrated in [feedback.json](examples/feedback.json).

## Checks and builds

```sh
npm test                 # Engine, UI and custom-element tests
npm run build            # Type checks + ESM library + standalone embed + demo
npm run build:standalone # A single-file demo-dist/survey-studio.html
npm pack --dry-run       # Review the package contents
```

The standalone HTML embeds its JavaScript, CSS, and logo, so it can be opened directly without a server. The multi-file development demo and script-tag example should be served over HTTP.

## What comes next

The reusable contract now includes the first authoring improvements. Drag reordering, a nested visual rule builder, a journey map, custom question renderers, richer theme controls and npm/CDN publication remain next. See [the roadmap](docs/ROADMAP.md) and [architecture](docs/ARCHITECTURE.md).

Host applications own response storage, identity, consent, and server-side validation. Parent flags control presentation and are not an authorisation boundary. There is no hosted survey service in this repository.

## Brand and licence

The original vector [logo](public/brand/mark.svg) and [repository banner](public/brand/repository-banner.svg) are included. Code and brand assets are available under the [MIT licence](LICENSE).
