# Gym Tracker

A simple app for logging workouts and seeing progress. It works on a phone and a PC, and saves everything to a private Google Sheet.

**No gym data is stored in this repo.** It only holds the app's code.

| File | What it does |
|---|---|
| `index.html` | What is on the screen |
| `style.css` | How it looks |
| `js/app.js` | Every screen, and what each button does |
| `js/gym.js` | The thinking: your routine, history, and up, same or down |
| `js/session.js` | The workout you are doing right now |
| `js/charts.js` | Draws the charts |
| `js/ui.js` | Small building blocks used on every screen |
| `js/store.js` | Saves on the device first, then sends to the sheet |
| `js/timer.js` | The rest timer |
| `js/icons.js` | The little pictures |
| `manifest.webmanifest` | The app's name and icon, so a phone can install it |
| `sw.js` | Keeps the app working without internet, and helps the rest alert |
| `google-sheet/Code.gs` | Goes inside the Google Sheet and writes the rows |

Uses the [Figtree](https://github.com/erikdkennedy/figtree) font (SIL Open Font License) and [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) (MIT).
