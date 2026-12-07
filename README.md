# timelessxi.gg

Website for Timeless XI: Reforged, a level 75 Final Fantasy XI private server launching soon. Static HTML served by GitHub Pages.

`data/nms.json` is generated from the server repo: `python3 tools/build_nms.py ../timeless-server` (every NM the live server spawns on a fixed timer, plus the six Land Kings, with live timers, levels and drop rates; the WotG NMs are left out while that content is off). The item pop-outs' text and icons (`data/items.json`, `data/icons/<id>.png`) come from the game's item DATs: `python3 tools/build_items.py "<FINAL FANTASY XI folder>"`, then run build_nms.py again so drop names match. The NM Tracker reads live status from `LIVE_URL` in `nm-tracker.html` (https://live.timelessxi.gg/status.json, the server's `tools/timeless/live_feed.py`).
