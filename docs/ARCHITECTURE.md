# Architecture

The JSON definition is the portable product. The framework-independent engine interprets it, the React player renders it, and the editor changes it. The Web Component packages both interfaces for non-React sites.

```text
Template JSON ── parseTemplate ── TypeScript engine
                                     │
                         ┌───────────┴───────────┐
                     React player          React editor
                         └───────────┬───────────┘
                              Web Component
                         script tag + Shadow DOM
```

## Boundaries

- `src/core/schema.ts`: Zod schemas, schema version 1, JSON import limits and cross-reference checks.
- `src/core/engine.ts`: typed conditions, visibility, forward branching, pagination, sanitised answers, and submission validation. No React or DOM dependency.
- `src/core/theme.ts`: serialisable theme tokens, CSS custom properties, and colour contrast calculation.
- `src/react/SurveyPlayer.tsx`: state, navigation, keyboard-friendly controls, async completion, and presentation.
- `src/editor/SurveyEditor.tsx`: controlled visual editor with outline, content, themes, conditions, issue navigation and preview. Persistence belongs to the host.
- `src/editor/history.ts`: session history recorded after controlled host acknowledgement, grouped typing, undo/redo and external replacement tracking.
- `src/editor/SurveyDesignPreview.tsx`: authored-page inspection independent of answer validation and branching. Test flow uses the unchanged respondent player.
- `src/editor/ValidationFields.tsx` and `src/core/validation.ts`: exact error paths, human-readable diagnostics and accessible field messages.
- `src/embed/index.tsx`: `survey-studio` custom element with isolated styles and host-facing properties/events.
- `demo/`: reference editor application. It autosaves valid templates to browser local storage; it holds responses in memory only.

## Journey semantics

Conditions use the answer's stable question ID or a dotted context path. Only earlier questions can be dependencies. Questions are evaluated in definition order; hidden and unreachable answers are removed before evaluating later conditions. A panel's visible questions are divided into pages using `questionsPerPage`. Changing an earlier answer can change the page count.

Panel branches run after that panel's questions are evaluated. The first matching branch wins and must point to a later panel. Skipped panels contribute no answers. There are no backward branches or condition cycles in schema v1.

Back navigation follows the current visible flow. If the current page becomes unreachable, navigation falls back to the first visible page. Completion validates all currently reachable required questions and returns a fresh timestamp and the sanitised answer object. Parent context is deliberately omitted from that payload.

No template contains JavaScript, HTML, network endpoints, or executable expressions. Text renders as text. Colours are validated six-digit hex values. Visibility is presentation logic; the host must validate responses and enforce permissions on its own server.

## Authoring state

The editor records up to 50 accepted changes in memory. A continuous edit to the same field is grouped until blur, navigation or a pause of one second. Structural actions are discrete. Replacements from the parent, including imports, become an undoable change; a new edit after undo discards the redo branch. Template JSON contains no history or UI state.

Design preview follows definition order and shows all questions, including conditional and currently unreachable questions. It never creates responses. Outline selection resolves its authored page; click-to-inspect focuses the matching settings field. Test flow uses the respondent engine and actual parent context. Invalid drafts cannot enter Test flow; fixing issues does not silently restart it.

Schema refinements attach errors to the offending reference or option. The editor uses these paths to choose the correct panel/question and Content, Theme or Logic tab, then focuses the field. `getTemplateIssues` exposes the same diagnostics to hosts without changing `parseTemplate` or schema version 1.

## Themes and styles

React consumers import the shipped CSS once. The library has no Tailwind build requirement. Survey styling uses scoped classes and per-instance `--ss-*` variables, with a few per-question overrides. The editor uses a fixed studio palette so the editing interface remains readable while a survey theme changes. The script build bundles React and CSS and renders inside a Shadow Root.

Native colour pickers and hex inputs are available for all supported survey tokens. Named swatches travel inside the template JSON. Focus and error colours are explicit tokens. Transition selection is a template setting; the operating system's reduced-motion preference always wins.

## Distribution

The package has three ESM entry points: core, React player, and editor. Vite builds shared chunks; `tsc` emits declarations. React and React DOM are peer dependencies. Zod is a runtime dependency. A separate IIFE build creates a self-contained script file with both player and editor; loading it registers the custom element once.

This is an alpha contract. Before a stable release, add schema migration fixtures, compatibility checks, package publication, CDN guidance, richer theming, and custom question renderers. Do not silently reinterpret `schemaVersion`.
