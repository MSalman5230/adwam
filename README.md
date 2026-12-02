<p align="center">
  <img src="apps/mobile/assets/logo.svg" width="112" height="112" alt="The Adwam logo, a bell with a crescent cut out">
</p>

<h1 align="center">Adwam</h1>

<p align="center">
  <b>Sunnah reminders, timed to your Hijri date and local prayer times.</b><br>
  Android · No account · Works offline after setup · Light and dark themes
</p>

<p align="center">
  <a href="https://github.com/MSalman5230/adwam/actions/workflows/ci.yml"><img src="https://github.com/MSalman5230/adwam/actions/workflows/ci.yml/badge.svg?branch=master" alt="CI"></a>
</p>

<table align="center">
  <tr>
    <td><img src="docs/release/android/assets/01-today.png" width="200" alt="Today shows the Hijri date, local prayer times and the Friday Sunnahs that are active now"></td>
    <td><img src="docs/release/android/assets/02-upcoming.png" width="200" alt="Upcoming lists the next 60 days of Sunnahs by date"></td>
    <td><img src="docs/release/android/assets/03-detail.png" width="200" alt="The Monday and Thursday fast with what to do and its hadith source"></td>
    <td><img src="docs/release/android/assets/04-reminders.png" width="200" alt="Reminders sets each reminder to push, in-app or off"></td>
  </tr>
  <tr>
    <td><img src="docs/release/android/assets/05-notification.png" width="200" alt="A notification the evening before says tomorrow is Thursday, a Sunnah fast"></td>
    <td><img src="docs/release/android/assets/06-rain.png" width="200" alt="Today shows a rain reminder with its duʿāʾ"></td>
    <td><img src="docs/release/android/assets/07-fasts.png" width="200" alt="A White Days fast is logged, two of three this month"></td>
    <td><img src="docs/release/android/assets/08-ramadan-dark.png" width="200" alt="The last ten nights of Ramadan in the dark theme"></td>
  </tr>
</table>

## What it does

- **Today** shows the Sunnah practices that apply right now, with prayer times for your city and the Hijri date you follow.
- **Every reminder explains itself.** It says what to do, when, and where the practice comes from, with excerpts and links to Sunnah.com and Quran.com.
- **Prayer reminders**, if you turn them on, arrive as each prayer begins and stay until you mark the prayer done. If it isn't done, a second one comes 15 minutes before its time ends.
- **You choose how each reminder reaches you:** a push, a card in the app only, or off. Set quiet hours, or pause fasting reminders when you need to.
- **Fasting trackers** keep count of voluntary fasts and Ramadan make-up days on your phone.
- **Upcoming** lists the next 60 days of Sunnahs by date, with filters for fasts and for the reminders that notify you.
- **Weather reminders** bring the duʿāʾ for rain when the first rain arrives after a dry week.
- **Hijri date corrections** follow announcements for your region. Adwam offers them, and applies one only if you accept.

The app calculates calendar reminders on the phone, so they work offline after setup. Supabase supplies date corrections and weather alerts.

## Development

See the [development setup](docs/development-setup.md) to run the app and backend. The [plan](docs/plan.md) says what is left before version 1 is complete on staging. The [phone test runbook](docs/runbooks/notification-test.md) covers Android reminder delivery.

## Licence

Adwam's original app, code, text and artwork may be reused for noncommercial purposes. Credit **Adwam by MSalman5230** and retain the licence when you redistribute that work. Commercial use requires written permission. Third-party material follows its own terms. [Adwam Noncommercial Licence](LICENSE)

## Sources and credits

- Evidence and translations credited in the app come from Sunnah.com, Quran.com and the named scholars and publishers. The app links to the original sources. [Sunnah.com](https://sunnah.com/) · [Quran.com](https://quran.com/).
- City data comes from GeoNames under CC BY 4.0. [GeoNames](https://www.geonames.org/) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- Forecast data comes from Open-Meteo under CC BY 4.0. [Open-Meteo](https://open-meteo.com/) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- Material Symbols are provided by Google under Apache-2.0. [Material Symbols licence](tools/icons/LICENSE.material-symbols).
