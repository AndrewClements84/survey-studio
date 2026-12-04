# Roadmap

## Increment 1 · working foundation

- [x] TypeScript core and versioned JSON schema.
- [x] Welcome and ending screens, per-panel pagination.
- [x] Text, long text, multiple choice, dropdown, checkboxes and rating.
- [x] Conditional questions/panels, parent context, forward branches.
- [x] Content editing, safe reordering, JSON import/export and live preview.
- [x] Colour pickers, hex entry, named swatches, presets, question overrides.
- [x] CSS variables, motion settings and reduced-motion support.
- [x] React entry points and script-tag Web Component build.
- [x] Integration examples, automated tests and repository branding.

## Increment 2 · authoring experience

- [x] Undo/redo with a visible history, grouped typing, shortcuts and recoverable template imports.
- [ ] Drag reordering with keyboard alternatives and dependency explanations.
- [ ] Visual nested all/any/not rule groups. Imported composite conditions already run and round-trip; today they are edited through JSON.
- [ ] Branch journey map, rule simulation and reachable-page diagnostics.
- [x] Click a question in the preview to inspect it; jump preview to selected panel. Separate Design and Test flow views.
- [x] A structured validation summary that links errors to fields, with inline errors and export focus.
- [ ] Fonts, spacing, component states, layouts and richer branding controls.

## Increment 3 · integration and adoption

- [ ] Publish an npm alpha and a version-pinned CDN example.
- [ ] A public playground and documentation site with copyable embeds.
- [ ] Custom question renderers and validation extension APIs.
- [ ] Optional response/draft persistence adapters and resume support.
- [ ] Schema migrations, localisation and accessibility audit.
- [ ] Separate player-only and editor script bundles to reduce payload for survey visitors.

Response storage, authentication, analytics, payments, file uploads, and AI generation are intentionally outside the first increment. Hosts choose their own storage and identity systems.
