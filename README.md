# Rocket Racing

A 3D drift game for the browser. No build step.

Run it from a local web server in this folder, for example `python3 -m http.server 8000`, and open http://localhost:8000.
Playing together from two devices, and records shared between players, work only in the version hosted on claude.ai. That page has to declare the `room`, `user` (scope `profile`) and `db` capabilities, and `downloads` for saving pictures from photo mode; `js/shared.js` keeps records at `records/<player>`, which each player writes for themselves.

Keys: WASD or arrows drive, Space handbrake, Shift or E clutch, V change car, F driver's view, H repair and wash the car, O photo mode, N change map, R reset, T settings.

The Riga streets map (`js/riga-data.js`) is made from Overture Maps data, which comes from OpenStreetMap: © OpenStreetMap contributors, Open Database License. The looks of the known houses are in `js/riga-looks.js`, by street and number; the photographs they follow are listed in [PHOTOS.md](PHOTOS.md). After changing its route, run `node tools/find-line.mjs riga` and `node tools/make-outlines.mjs` again.

The Biķernieki map (`js/bikernieki-data.js`) is the big combined lap from OpenStreetMap: © OpenStreetMap contributors, Open Database License. The map data only says where the road climbs and falls, so the heights are estimates, and the road is 14 m wide to leave room for drifting. After changing it, run `node tools/find-line.mjs bikernieki > js/line-bikernieki.js` and `node tools/make-outlines.mjs > js/maps-info.js` again.

The ash, oak and birch trees (`js/tree-shapes.js`) are skeletons grown by [EZ-Tree](https://github.com/dgreenheck/ez-tree) (MIT) and slimmed down; `tools/make-tree-shapes.mjs` says how to make them again. The game itself does not need EZ-Tree.
