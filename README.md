# Site Viewport & User-Agent Switcher

Chrome Extension built with Manifest V3 and TypeScript.

It lets you:

- inspect the current page's `meta[name="viewport"]`
- insert, update, or delete the viewport tag
- apply User-Agent overrides to the current tab or the exact current hostname
- reset the current context back to defaults

## Features

- Manifest V3 service worker architecture
- Popup UI with current hostname display
- Viewport inspection and mutation through `chrome.scripting`
- User-Agent request-header overrides through `chrome.declarativeNetRequest`
- `chrome.storage.local` persistence for domain-scoped UA rules
- Deterministic rule replacement to avoid duplicate or stale rules

## Project Structure

```text
src/
  background/   MV3 service worker and DNR rule management
  content/      DOM-side viewport mutation logic executed in page context
  popup/        Popup HTML, CSS, and UI logic
  shared/       Message contracts, storage schema, domain/rule utilities, UA presets
scripts/
  build.mjs     esbuild-based extension build
manifest.json   MV3 manifest copied into dist/
```

## Permissions

The extension requests:

- `storage`
  - persist domain-scoped User-Agent overrides
- `tabs`
  - read the active tab URL and hostname
- `scripting`
  - inspect and mutate the page viewport meta tag
- `declarativeNetRequestWithHostAccess`
  - create request-header override rules for User-Agent
- `host_permissions: ["<all_urls>"]`
  - allow operation on arbitrary websites

## Build and Load

Install dependencies:

```bash
pnpm install
```

Build the extension:

```bash
pnpm build
```

Typecheck and lint:

```bash
pnpm typecheck
pnpm lint
```

Load in Chrome:

1. Open `chrome://extensions`
2. Enable Developer mode
3. Click `Load unpacked`
4. Select the generated `dist` directory

## Usage

### Viewport

1. Open the popup on a normal `http` or `https` page.
2. The popup reads the current viewport state.
3. Edit the viewport content string.
4. Click `Insert / Update` to create or update the tag.
5. Click `Delete` to remove all viewport tags from the page.

Behavior notes:

- If multiple viewport tags exist, the first one is treated as canonical for inspection.
- Delete removes all viewport tags to avoid stale duplicates.
- If the document has no `<head>`, the extension creates one before inserting the tag.

### User-Agent

1. Choose a preset or `Custom`.
2. Select scope:
   - `Current tab`: session-only rule, not persisted
   - `Current domain`: exact-host rule, persisted in `chrome.storage.local`
3. Click `Apply UA`.
4. Reload or navigate again to apply the override to future requests.

Reset options:

- `Reset Selected Scope` clears the current tab rule or exact-host domain rule
- `Reset Everything to Defaults` clears the current page viewport tag, tab rule, and current hostname domain rule

## Manual Test Checklist

Use these pages for quick verification:

- viewport: `https://example.com`
- User-Agent: `https://httpbin.org/user-agent`

### Viewport checklist

1. Open `https://example.com`
2. Open the popup and click `Refresh`
3. Confirm the viewport section shows either `Viewport tag detected` or `No viewport tag detected`
4. Change the viewport content and click `Insert / Update`
5. Confirm the popup reflects the new content
6. Click `Delete`
7. Confirm the popup shows that no viewport tag exists

### User-Agent checklist

1. Open `https://httpbin.org/user-agent`
2. Open the popup and select `Current tab`
3. Choose a preset such as `Car`
4. Click `Apply UA`
5. Reload the page
6. Confirm the response body shows the selected UA string
7. Check the popup `Rule debug` card
   - tab rule should show `active`
8. Click `Reset Selected Scope`
9. Reload the page
10. Confirm the response body returns to the default UA

### Domain scope checklist

1. Open a page on a specific hostname such as `https://www.youtube.com`
2. Apply a UA override with `Current domain`
3. Reload the page
4. Confirm the popup `Rule debug` card shows the domain rule as `active`
5. Open another page on the exact same hostname
6. Confirm the override still applies
7. Open a different hostname or subdomain
8. Confirm the override does not apply there

## Storage Schema

Domain-scoped state is the only persisted source of truth:

```ts
type StorageState = {
  domainUaProfiles: Record<
    string,
    {
      preset: 'pc' | 'mobile' | 'tv' | 'car' | 'ios-13' | 'custom';
      userAgent: string;
      updatedAt: string;
    }
  >;
};
```

Tab-scoped state is not persisted. It is stored only as MV3 session DNR rules.

## Rule Strategy

- Tab scope:
  - session rule id = `1_000_000 + tabId`
- Domain scope:
  - dynamic rule id = `10_000_000 + hash(normalizedHostname)`
- Domain matching:
  - exact hostname only
  - `app.example.com` does not apply to `example.com`
  - `example.com` does not apply to `www.example.com`

When a UA override is re-applied:

1. the existing deterministic rule id is removed first
2. the new rule is added with the same id

This prevents duplicate or stale rules.

## Known Limitations

- MV3 User-Agent overrides modify request headers, not the full browser identity.
- `navigator.userAgent` and User-Agent Client Hints may not fully match the overridden request header.
- Sites that rely on Client Hints or feature detection may still behave differently.
- UA changes do not retroactively affect an already loaded page. Reload or next navigation is required.
- Special pages such as `chrome://` and other unsupported URLs do not allow viewport mutation or domain-scoped UA rules.
- `meta[name="viewport"]` often has limited visible effect in a desktop-sized browser window. It is more noticeable on mobile layouts or Chrome responsive mode.

## Development Notes

- Bundler: `esbuild`
- Output:
  - `dist/background.js`
  - `dist/popup.js`
  - `dist/popup.html`
  - `dist/popup.css`
  - `dist/manifest.json`
