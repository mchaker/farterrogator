# AGENTS.md - Guidance for AI Agents Working in This Repo

**Farterrogator** is a client-side React SPA that interrogates images to produce Danbooru-style tags (and artist style matches). It talks to tagger backends (gpu.garden or a local service on port 8000) and is deployed on Cloudflare Pages. Read `README.md` for the product overview and backend setup; this file covers how to write code that fits the project.

## Tech stack

- **React 19 + TypeScript + Vite 6** - SPA, no router, no server-side rendering.
- **Tailwind CSS 4** (via `@tailwindcss/postcss`) - utility classes only, no CSS modules. `index.css` is the single stylesheet.
- **Konsta UI** (`konsta/react`) for app shell primitives, **lucide-react** for icons.
- **i18next + react-i18next + i18next-browser-languagedetector** for i18n (see below).
- **pnpm** is the package manager. CI builds with `--frozen-lockfile`: any `package.json` change must be accompanied by a matching `pnpm-lock.yaml` update.

There is no test runner or linter configured. Verify changes with `pnpm typecheck` (Vite strips types without checking them), `pnpm check-locales`, `pnpm build`, and `pnpm dev` (port 3000). CI (`.github/workflows/ci.yml`) runs the same checks on every PR.

## Repository structure

```
App.tsx                  Root component: all app state, interrogation flow, settings persistence
index.tsx                Entry point; imports ./i18n/config and wraps <App /> in <Suspense>
types.ts                 ALL shared types live here (Tag, TaggingSettings, BackendConfig, AppState, ...)
api/                     localtagger's API contract: openapi.json (copied from localtagger) and
                           schema.generated.ts (generated from it; never edit by hand)
components/              Presentational components, one per file, named exports (export const Foo: React.FC)
  Header.tsx             Top navbar with logo, language selector, and theme toggle
  ImageUpload.tsx        Fixed-height dropzone, preview, and ZIP/TAR archive extractor
  InfoTip.tsx            Shared portaled hover/focus/click tooltip
  LanguageSelector.tsx   Portaled locale menu
  Results.tsx            Single-image tag results, NAI Ready PNG export, and Kaloscope artist matches
  Skeleton.tsx           Shared layout-matched loading placeholder
  Spinner.tsx            Shared accessible loading ring (respects reduced motion)
  ThemeToggle.tsx        Light / System / Dark segmented control
  ToleranceControl.tsx   Backend settings (ModelSettings) and output/threshold controls (ToleranceControl)
hooks/                   Custom hooks (useTheme)
services/                Pure logic / API clients, no React imports
  taggerService.ts         Tag generation, batch processing, backend requests
  kaloscopeService.ts      Artist style similarity matching
  pngMetadata.ts           "NAI Ready" PNG metadata embedding
i18n/
  config.ts                i18next init (custom dynamic-import backend, language detection)
  locales/*.json           One file per language; en.json is the source of truth
functions/               Cloudflare Pages Functions - CORS proxies that mirror the Vite dev proxies
                           (currently functions/interrogate/gpu-garden/[[path]].ts)
vite.config.ts           Dev/preview proxies, manualChunks, @ -> repo-root alias
public/                  Static assets, including danbooru_tags.csv
```

Conventions to follow:

- **State lives in `App.tsx`** and is passed down via props. Don't introduce a state library or context unless asked.
- **Shared types go in `types.ts`**, not inline in components or services.
- **Backend API types come from localtagger's contract.** `types.ts` derives `TaggerModelInfo`, `ArtistMatch` and the response types from `api/schema.generated.ts`; don't hand-write backend shapes. When localtagger's API changes, run `pnpm sync-api` (or `LOCALTAGGER_REF=v2.1.0 pnpm sync-api` for a release tag), fix any type errors, and commit both files in `api/`. A nightly CI run builds against localtagger `main` and goes red when a backend change would break this app.
- **Services are framework-free**: plain async functions, no hooks, no JSX. Components never call `fetch` directly (the one exception is `components/Results.tsx`, which calls the Danbooru API directly for artist post counts and preview thumbnails; it is not a backend route).
- **Persistence**: user settings are saved to `localStorage` (`taggingSettings`, `backendConfig`). When changing the shape of a persisted object, add a migration in the `useState` initializer like the existing `triggerPhrase -> whitelist` migration in `App.tsx`.
- **Styling**: stone palette (`stone-100`/`stone-800` etc.) with red accents; every color utility needs a `dark:` counterpart. Match the existing class patterns rather than inventing new ones. The `.k-checkbox-sm` class in `index.css` shrinks Konsta checkboxes for inline settings use; reuse it instead of restyling `konsta/react` `Checkbox` inline.
- **Theme initialization**: `hooks/useTheme.ts` toggles the `.light`/`.dark` class on `<html>`, but it runs inside `App.tsx` (which is wrapped by `<Suspense>` in `index.tsx`). A matching inline script in `index.html` `<head>` applies the theme class **before React mounts** so first paint and the `<Suspense>` fallback render in the correct theme (`dark:` variants are class-based via Konsta's `@custom-variant dark`). If you change the theme key name, storage key, or `auto` resolution logic in `useTheme`, update that script to match; they must stay in sync.
- **Backend routing**: requests go through path prefixes (`/interrogate/gpu-garden`, `/kaloscope`, `/tag`, ...). Adding a new backend route means updating **three places**: `vite.config.ts` `server.proxy`, the duplicated `preview.proxy` block, and a Cloudflare Pages function in `functions/`.
- **Settings UI**: `components/ToleranceControl.tsx` exports two components rendered as separate panels in `App.tsx`: `ModelSettings` (model selection, top) and `ToleranceControl` (output/threshold controls, bottom). `TaggerModelInfo.group` (renamed from `family`) groups models in the `<select>` `<optgroup>`s; the i18n key is still `settings.backend.families.*` (keyed by the `group` value, not renamed). `TaggingSettings.ignoreModelThresholds` is **client-side only**; it is not sent to the backend. `appendOutputParams` in `services/taggerService.ts` is the single source of truth for what `TaggingSettings` fields become query params.
- **Safebooru toggle**: `Results` takes a `useSafebooru` prop (default `true`) that switches the Danbooru artist-lookup host between `safebooru.donmai.us` and `danbooru.donmai.us`. Post-count and preview-fetch caches in `Results.tsx` are keyed by host, so toggling it refetches rather than serving stale entries.
- **Auto-fallback**: `BackendConfig.autoFallback` (client-side only, not sent to the backend) toggles automatic switching between the main backend (`MAIN_BACKEND_URL` in `App.tsx`, `https://localtagger.gpu.garden`) and the fallback (`FALLBACK_BACKEND_URL`, `https://mooshie-localtagger.hf.space`). Two effects in `App.tsx` handle it: on mount, if we're on the fallback and the main is back up, switch back; when `health` goes `down` while on the main, switch to the fallback if it's up. Custom addresses are never touched; both effects guard on `taggerBaseUrl === MAIN/FALLBACK_BACKEND_URL`. The checkbox lives in `ModelSettings` (`components/ToleranceControl.tsx`), left-aligned in the same row as the reset button.
- **Clickable form rows and valid Konsta DOM**:
  - Konsta's `ListInput` only wires clicks on the input element itself, so pass `focusRowInput` from `components/ToleranceControl.tsx` to every `ListInput` and slider `ListItem`.
  - Pair every Konsta `Range` (`inputId`) with a `<label htmlFor={id}>`.
  - Konsta `<ListItem label>` renders a `<label>` wrapper and `<Toggle>` defaults to `component="label"`, so always pass `component="div"` on `<Toggle>` inside `<ListItem label>` to avoid nested `<label>` elements.
  - Never place a `<button>` (such as `<InfoTip />`) inside `<ListItem label>`; omit `label`, handle full-row toggle on `<ListItem onClick>` ignoring clicks on `button, label, input`, and give the `<Toggle>` a `sr-only` label child.

## UI & Design Language Rules

All UI changes must conform to these rules:

1. **No colored left borders on containers**: do not add `border-l-*` accent bars on cards, alerts, headers, or list containers.
2. **Show, don't tell**: avoid explanatory `<p>` captions or helper lines under controls; move necessary help into `<InfoTip />` (`components/InfoTip.tsx`, portaled to `document.body`).
3. **Never nest or stack modals**: keep overlays mutually exclusive or use in-place views.
4. **Plain, direct copy**: no marketing fluff, filler intro text, or em dashes.
5. **Minimal chrome**: keep Results inside a single rounded panel separated by hairline `border-t`/`divide-y` dividers rather than nested bordered cards or decorative footer pills.
6. **Reserve badges for exceptions**: use pill badges only for exceptions (`Gated`, warnings, errors); format routine metadata (counts, models, formats, batch-only tags) as muted text separated by `·`.
7. **Zero layout shift (CLS = 0)**: keep fixed-height or `aspect-square` frames for image previews, artist popovers, and status rows; add `tabular-nums` to counters and percentages; float transient progress bars as overlays.
8. **Full-row clickability with valid HTML**: wrap interactive list rows as `<li><div role="button" tabIndex={0}>` with `Enter`/`Space` handling, keeping sibling links/buttons outside the `role="button"` element.
9. **Proven app patterns**: use native `<optgroup>`/`<select>`, segmented controls, and portaled menus/tooltips.
10. **One loading system**: always use shared `<Spinner />` (`components/Spinner.tsx`) and `<Skeleton />` (`components/Skeleton.tsx`) instead of Konsta `<Preloader />`, `Loader2`, ad-hoc CSS spin rings, or bare loading text.

## i18n - required practice

This app is fully internationalized into 12 languages. **Every user-visible string must go through i18next.** Hardcoded UI strings are a bug.

### Files and loading

- Locale files: `i18n/locales/{en,de,es,fr,hi,it,ja,ko,pt,ru,zh-CN,zh-TW}.json`.
- `en.json` is the canonical source of truth; `fallbackLng` is `en`.
- Locales are loaded lazily via a dynamic `import('./locales/${language}.json')` in `i18n/config.ts` (code splitting). **File names must exactly match the language codes** used by the detector and `LanguageSelector` (`zh-CN`, `zh-TW` keep their region suffix; all others are bare two-letter codes).
- Language detection order: querystring -> cookie -> localStorage -> navigator -> htmlTag. `App.tsx` syncs `document.documentElement.lang` on language change; don't duplicate that elsewhere.

### Key structure

Keys are nested by feature/screen, mirroring the component that uses them:

```
app.*       title, copyright, logoAlt, madeBy
common.*    shared strings (changeLanguage, languageSelection)
upload.*    results.*    status.*    settings.*    errors.*    theme.*
```

- Add new keys to the section matching the consuming component; create a new top-level section only for a genuinely new screen/feature.
- Use camelCase leaf keys (`troubleshootTagger`, `naiReady`).
- Never reuse one key for two different meanings just because the English happens to match; translations may diverge.

### The cardinal rule: key parity across all 12 locales

All locale files must maintain **identical key sets** (verified by `pnpm check-locales`). Keep it that way:

1. Adding a string -> add the key to `en.json` **and all 11 other locale files** in the same change, with real translations (not English copies or machine-garbled placeholders).
2. Removing/renaming a key -> apply to all 12 files.
3. Before finishing any change that touches locales, run `pnpm check-locales`.

### Using translations in components

- Use the `useTranslation` hook: `const { t } = useTranslation();` then `t('results.copyAll')`.
- **Interpolation** uses `{{var}}`: `t('app.copyright', { year })`. Placeholder names must be identical in every locale file; translators may reorder them but never rename them.
- **Inline markup** (e.g. links or emphasis) inside a translation must use the `<Trans>` component, never string concatenation or `dangerouslySetInnerHTML`:
  ```tsx
  <Trans
    i18nKey="app.madeBy"
    components={{
      mooshieblob: <a href="https://mooshieblob.com/" />,
      ashtaka: <a href="https://github.com/AshtakaOOf" />,
    }}
  />
  ```
  Keep the same tags present in every locale's version of the string. Named components are used for links and inline formatting.
- Never build sentences by concatenating `t()` fragments or embedding English words around a `t()` call; word order differs across languages. Put the whole sentence in one key and interpolate.
- Strings produced in non-component code (e.g. error messages flowing out of services) must not be baked-in English. Services throw `I18nError` (defined in `types.ts`) carrying an i18n key + interpolation params; the component layer catches it and renders `t(err.key, err.params)`; see the catch block in `App.tsx` and the throws in `services/taggerService.ts`.

### What NOT to translate

- Brand and product names: **Farterrogator**, **NAI**, **NovelAI**, **GPU Garden** / `gpu.garden`, **Kaloscope**.
- Tagger model identifiers (e.g. `wd-swinv2-v3`, `camie-v2`) and Danbooru tags/categories as data; category *labels* shown in the UI come from `settings.categories.*` and ARE translated.
- URLs, endpoints, code, and file formats (PNG, JPG, WEBP, GIF).

### Adding a new language

1. Create `i18n/locales/<code>.json` as a full translation of `en.json` (every key).
2. Add an entry to the `languages` array in `components/LanguageSelector.tsx`. The first two entries (`en`, `es`) and the divider are pinned; entries below the divider are sorted alphabetically by the romanization of the endonym (see the existing comments).
3. If the code has a region suffix, check the `displayLang` logic in `LanguageSelector.tsx` (currently only `zh-*` keeps its suffix).
4. No config change needed; the dynamic-import backend picks the file up by name.

## Commit hygiene

- Match the existing concise commit style (see `git log`): one line, present tense, scoped to what changed.
- Keep diffs minimal; don't reformat untouched code.
