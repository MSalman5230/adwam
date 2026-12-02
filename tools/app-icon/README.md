# App icon

The Adwam logo is a bell with a crescent cut out: a dark forest mark (`#0D2A20`) on a mint tile (`#8FCBB0`). It started as concept 17, "Lunar Bell", which the owner chose on 3 December 2026. `generate.py` redraws it from circles and curves.

Run `python tools/app-icon/generate.py` from the repository root. It needs Python 3 with Pillow. It writes:

| File | Use |
|---|---|
| `apps/mobile/assets/icon.png` | Full-bleed 1024 px icon |
| `apps/mobile/assets/icon-foreground.png` | Adaptive icon foreground. The crescent is transparent, so the mint background shows through. |
| `apps/mobile/assets/icon-monochrome.png` | Android 13 themed icon |
| `apps/mobile/assets/notification-icon.png` | White status bar icon, 24 dp with a 2 dp margin |
| `docs/release/android/assets/play-icon.png` | 512 px Google Play icon |
| `apps/mobile/assets/splash-icon.png`, `splash-icon-dark.png` | Launch screen bell, dark on the mint tile colour, or mint on the dark theme's paper |
| `apps/mobile/assets/logo.svg` | Vector master on a rounded mint tile, used in the repository README |
| `apps/mobile/src/icons/logo.generated.ts` | The path `LogoMark` draws in the app |

When the shape or colours change:

- Keep the adaptive icon's and the light splash screen's `backgroundColor` in `apps/mobile/app.config.ts` the same as the tile colour.
- Copy the new `logoPath` into `LOGO` in [docs/mobile-app-ui.html](../../docs/mobile-app-ui.html).
- Make a new native build, because the launcher and notification icons are Android resources.
