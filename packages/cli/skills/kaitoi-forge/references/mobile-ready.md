# Making a web app work well as a native app

Read this before changing a layout for phones, or when a preview screenshot shows content under
the notch, an empty band at the top, a clipped bottom, or a blank screen.

## What Forge changes in index.html

Forge edits the entry HTML in a few places and leaves the rest byte for byte:

- **Viewport.** It adds `viewport-fit=cover` to the viewport meta tag, or adds the whole tag if
  the page has none, so the app can draw behind the status bar and home indicator.
- **Safe-area padding.** It pads `body` by `env(safe-area-inset-*)` only when the page doesn't
  handle the safe areas itself, meaning the page's own viewport has no `viewport-fit=cover` and
  its HTML has no `env(safe-area-inset-…)`. As soon as the page does either, Forge leaves its
  layout alone.
- **Background and theme color.** A `theme-color` meta tag from the page's background. When the
  config sets `capacitor.backgroundColor` and the page sets no background, that color is painted
  on `html`.
- **Startup splash.** An overlay with the splash image that fades out about half a second after
  launch, or almost at once with reduced motion.
- **Emoji.** Emoji in visible text become small Twemoji images, so they look the same on iOS
  and Android. Emoji inside scripts, styles, attributes and form fields are left alone.
- **Local files** the page references are copied into the app. For a single HTML file, files
  outside its folder go to `_forge_external/` and the references to them are rewritten. Missing
  files show up in the `warnings` of `build` and `preview`.

## Safe areas

On iPhones with a notch or Dynamic Island, the status bar area is about 44–62 pt tall
depending on the model, and the home indicator area about 34 pt. Two ways to handle it:

1. **Let Forge do it.** Leave `viewport-fit=cover` and `env()` out of the page, and Forge pads
   `body`. That's fine for pages that scroll as a whole.
2. **Handle it in the page.** Pages with fixed or sticky headers, tab bars, or full-screen
   layouts need this, because `body` padding doesn't move `position: fixed` elements:

```html
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
```

```css
.app-header { padding-top: env(safe-area-inset-top); }
.tab-bar    { padding-bottom: env(safe-area-inset-bottom); }
```

The most common mistake is a fixed offset on top of the inset, such as
`padding-top: calc(env(safe-area-inset-top) + 76px)` when the 76px was really meant to clear a
status bar. On a phone the inset already covers the status bar, so this leaves an empty band
below it. If the design calls for a minimum gap that's also correct in a desktop browser, where
the inset is 0, use `max()`:

```css
.screen { padding-top: max(72px, calc(env(safe-area-inset-top) + 10px)); }
```

Check the result in a preview screenshot rather than reasoning about it: inset values differ
between devices.

## Backgrounds

Give `html` or `body` a background color. That color shows while the page loads, behind
overscroll bounce, and in the status bar area. Forge also uses it for the launch screen when
there's no icon to take a color from. A dark app without one shows white flashes.

## Network and APIs

- The app's origin is `capacitor://localhost` on iOS and `https://localhost` on Android. APIs on
  other domains need CORS that allows these origins.
- Plain `http://` requests are blocked outside `forge dev`. Use `https://`.
- Navigating the whole page to another domain opens it outside the app, unless that hostname
  is in `capacitor.allowNavigation`. That's useful for sign-in pages that must run inside the app.
- There's no server: API routes, server-side rendering and `.php` files won't run. For
  Next.js, use `output: "export"`; data has to come from an API.

## Routing

The app starts at `/index.html`. Routers using the root base path (`/`) or hash routing
(`#/settings`) work. Configure the bundler's base path as `/` or `./`, not a subfolder such as
`/my-app/`. Check deep routes in a preview.

## Phone ergonomics

- Inputs with a font size under 16px make iOS zoom in when focused.
- Hover-only interactions don't exist on touch screens. Give everything a tap target of about
  44×44 pt.
- Prefer `100dvh` to `100vh` for full-height layouts. The same page usually also runs in mobile
  browsers, where `100vh` is taller than the visible area.
- Add `-webkit-tap-highlight-color: transparent` to custom buttons, if the grey tap flash looks
  out of place.
