# E46 Compact city drift

A 3D drift game for the browser. No build step.

Run it from a local web server in this folder, for example `python3 -m http.server 8000`, and open http://localhost:8000.
Playing together from two devices, and records shared between players, work only in the version hosted on claude.ai. That page has to declare the `room`, `user` (scope `profile`) and `db` capabilities; `js/shared.js` keeps records at `records/<player>`, which each player writes for themselves.

Keys: WASD or arrows drive, Space handbrake, Shift or E clutch, V change car, F driver's view, H repair the car, N change map, R reset, T settings.

The Riga streets map (`js/riga-data.js`) is made from Overture Maps data, which comes from OpenStreetMap: © OpenStreetMap contributors, Open Database License. The looks of the known houses are in `js/riga-looks.js`, by street and number; the photographs they follow are listed in [PHOTOS.md](PHOTOS.md). After changing its route, run `node tools/find-line.mjs riga` and `node tools/make-outlines.mjs` again.
