# Napsys UI proposal

A separate, local-only React prototype for a quieter investment research workspace.
The current application, authentication, database and business logic are unchanged.
All companies and figures in this proposal are fictional.

## Preview

From the Napsys project root, using the existing npm dependencies:

```powershell
npm run design:preview
```

Open `http://127.0.0.1:5183`.

```powershell
npm run design:check
npm run design:build
```

The build is written to `dist/design-preview`, separately from the normal app build.
The build also creates `dist/design-preview/Napsys-design-proposal.html`, a
self-contained preview that opens directly in a browser without a server.

## Explore

- The overview has working company search, type filters, sorting and table/card views.
- Select a company to read its thesis, financial history and notes.
- Open its valuation to adjust assumptions or try the three scenarios.
- Save a draft to carry its assumptions back to the company page.
- Add notes and find them on the company page and in the overview notebook.
- Switch between Swedish and English with the language button.

Drafts and notes live in React memory and reset when the page reloads. Navigation
uses URL fragments so browser back/forward works. The prototype makes no API calls.

## Design direction

Warm paper backgrounds, a forest-green navigation rail, restrained sage accents,
serif page headings and aligned financial figures. Colour highlights meaning;
the main screen gives more room to comparing companies and returning to research.

The proposal intentionally covers three representative screens: the overview,
company research and valuation. It is a design review artifact, not a replacement
for all of Napsys's existing features.
