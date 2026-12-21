# Brand

Colours and logo come from the Shortcut Branding Proposal. Its app-design pages
were not used; the app keeps its own layout.

| Colour | Hex | Used for |
| --- | --- | --- |
| Maroon | `#961a0c` | Actions (primary buttons, selected slot, date tiles), storefront header, theme colour |
| Electric orange | `#ff542e` | The logo, counts, shop tiles, focus rings on dark |
| Fresh mint | `#d1db82` | "Open now", success tints, shop tiles |
| Charcoal | `#1c1c1c` | Text, dark buttons, dashboard sidebar |
| Cream | `#fcfaf2` | Page background, text on maroon and charcoal |

Small text never sits in white on orange (3:1). Actions use maroon with cream text instead.

The artwork is in `packages/core/src/brand.ts`: the SHORTCUT wordmark with its
looped R, and the cut-off SC monogram, as SVG paths shared by web and mobile.

- Web: `components/Logo.tsx` draws the wordmark; `app/icon.svg` and `app/apple-icon.png` are the monogram icons.
- Mobile: `components/Wordmark.tsx`; `assets/` holds the app icon, the adaptive icon, the splash, the favicon and the notification icon.

The proposal's typefaces (PP Pangaia, FigGrotesk) are commercial and are not bundled.
