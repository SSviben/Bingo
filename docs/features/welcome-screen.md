# Welcome Screen (mobile)

The first screen a player sees after installing the app: the Health Bingo logo, the tick app-mark, a
one-line pitch and a **GET STARTED** button, on a plain white background. It is shown once per
install. Identical on iOS and Android — one React Native screen, no platform branches and no native
config.

## Behaviour

- **All-white screen.** There is no coloured panel; the screen background is `COLORS.primary.white`
  top to bottom. (Until 2026-11-26 the lower 60% was a `COLORS.primary.green` panel with a 72pt mark
  straddling the seam.)
- **Vertically centred group, in order:** logo → tick mark → title "Join fun health challenges with friends and
  family." (navy, `COLORS.primary.blue`) → pink **GET STARTED** button (`COLORS.primary.pink`).
- **GET STARTED** marks the welcome as seen and navigates to the auth flow. Because the flag is
  persisted, the screen is not shown again on later launches.
- No carousel, Skip or Next — the multi-slide version was removed on 2026-09-22.

## Implementation — `apps/mobile/src/screens/Welcome/index.tsx`

**Imports.** `useNavigation` (React Navigation) to leave the screen; `CustomButton` from
`components/common` for the CTA; `SCREEN_NAMES` for the auth route name; `useWelcomeScreenStore`
(`store/welcome.store.ts`, persisted) for the seen flag; `COLORS` / `FONTS` from `theme`.

**Module constants.**
- `DEVICE_WIDTH` — window width, read once at module load.
- `MARK_SIZE` — side of the square tick mark: `min(round(DEVICE_WIDTH × 0.3), 140)`. 30% of the
  screen width (≈117pt on a 390pt phone, 96pt on a 320pt one) so the mark keeps the same visual
  weight across phones; the 140pt cap stops it ballooning on tablets.

**`WelcomeScreen`.** `handleGetStarted` calls `setWelcomeScreenCompleted(true)` then
`navigation.navigate(SCREEN_NAMES.AUTH)`.

- `LOGO_HEIGHT` — `round(DEVICE_WIDTH × 385 / 612)`, the logo's natural height at full screen width
  (385/612 is `logo.png`'s aspect ratio).

**Layout logic.** Two stacked blocks inside a white `flex: 1` container with
`justifyContent: 'center'` and 32pt vertical padding, so logo + mark + title + button sit together as
**one group centred vertically on the screen** — the client asked for this explicitly; do not pin the
content to the bottom or let the logo float alone in the upper half.

1. `logoContainer` — `LOGO_HEIGHT` tall with `flexShrink: 1`, holding `welcome/logo.png` at
   100% × 100% with `resizeMode="contain"`. The visible gap between the wordmark and the mark is the
   PNG's own transparent margin, not a style.
2. `content` — natural height (32pt sides, 24pt gap): the mark (`welcome/mark-1.png`, `MARK_SIZE`
   square), the title, then the button in a row `DEVICE_WIDTH × 0.8` wide.

The logo is the only shrinkable element on purpose: the content block has a fixed minimum height
(mark + up to four title lines on narrow phones + button), so on a short screen where the group does
not fit, the logo scales down — never clips — and the button stays on screen.

## Assets — `apps/mobile/src/assets/images/welcome/`

- `logo.png` — 612×385 wordmark with built-in transparent margin.
- `mark-1.png` — 299×299 tick app-mark (navy rounded square, green circle, navy tick). At
  `MARK_SIZE` on a 3× device it is upscaled slightly (≈117pt needs 351px); replace with a ≥420px
  export if it ever looks soft.
