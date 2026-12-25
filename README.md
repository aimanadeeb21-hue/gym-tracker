# Gym Tracker

A simple app for logging workouts and seeing progress. It works on a phone and a PC, and saves everything to a private Google Sheet.

**No gym data is stored in this repo.** It only holds the app's code.

This is the first test version. It checks that saving, the home screen icon and the rest timer work.

| File | What it does |
|---|---|
| `index.html` | What is on the screen |
| `style.css` | How it looks |
| `js/app.js` | What each button does |
| `js/store.js` | Saves on the device first, then sends to the sheet |
| `js/timer.js` | The rest timer |
| `js/icons.js` | The little pictures |
| `manifest.webmanifest` | The app's name and icon, so a phone can install it |
| `sw.js` | Keeps the app working without internet, and helps the rest alert |
| `google-sheet/Code.gs` | Goes inside the Google Sheet and writes the rows |

Uses the [Figtree](https://github.com/erikdkennedy/figtree) font (SIL Open Font License) and [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) (MIT).
