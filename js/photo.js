// Photo mode: the moment stands still, the camera goes round the car, and the picture can be saved.
const $ = id => document.getElementById(id), clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const NEAR = 2.6, FAR = 16, coarse = matchMedia('(pointer: coarse)'), turned = matchMedia('(pointer: coarse) and (orientation: portrait)');

// game: { camera, graphics, car, room(dx, dz, want), floor(x, z), bounds, options(pan), clean(on), blurs, name(), note, pause() }
// `car` is { x, y, z, h, vx, vz }: where the car stands and how fast it was going.
export function createPhoto(game) {
  const { camera, graphics } = game, view = {}, fingers = new Map(); let open = false, dirty = false, idle = 0, busy = false, lens = 56;
  // On claude.ai a page can't start a download by itself; the site does it. Null for guests who only have the link.
  let saver = null; const asked = globalThis.claude?.use ? Promise.resolve(globalThis.claude.use('downloads')).then(d => { saver = d; }, () => {}) : null;

  const SLIDERS = { zoom: v => { view.zoom = v; }, tilt: v => { view.tilt = v; }, blur: v => { view.blur = v; } };
  const showSliders = () => { for (const k in SLIDERS) $('photo-' + k).value = view[k]; };
  for (const k in SLIDERS) { const e = $('photo-' + k); e.addEventListener('input', () => { SLIDERS[k](+e.value); dirty = true; }); e.addEventListener('pointerup', () => e.blur()); }

  // The first view: from the front corner on the side the car slides to, unless a wall is in the way there.
  function frameUp() {
    const c = game.car, side = Math.sign(c.vx * Math.cos(c.h) - c.vz * Math.sin(c.h)) || 1, turns = [.7, -.7, 1.3, -1.3, 2.4, -2.4].map(a => c.h + a * side);
    const room = turns.map(a => game.room(Math.sin(a), Math.cos(a), 6)), at = room.findIndex(r => r > 5);
    Object.assign(view, { turn: turns[at < 0 ? room.indexOf(Math.max(...room)) : at], rise: .15, far: 6, side: 0, up: 0, zoom: 1, tilt: 0, blur: game.blurs && Math.hypot(c.vx, c.vz) > 4 ? .4 : 0 }); showSliders(); dirty = true;
  }
  function place() {
    const c = game.car, B = game.bounds, flat = Math.cos(view.rise), s = Math.sin(view.turn), k = Math.cos(view.turn);
    const x = c.x + k * view.side, y = c.y + .62 + view.up, z = c.z - s * view.side, far = Math.min(view.far, game.room(s, k, view.far * flat) / Math.max(.2, flat));
    const px = clamp(x + s * flat * far, B.x0 - 1, B.x1 + 1), pz = clamp(z + k * flat * far, B.z0 - 1, B.z1 + 1);
    camera.up.set(0, 1, 0); camera.position.set(px, Math.max(y + Math.sin(view.rise) * far, game.floor(px, pz) + .25), pz); camera.lookAt(x, y, z); camera.rotateZ(-view.tilt * Math.PI / 180);
    camera.fov = 2 * Math.atan(Math.tan(25 * Math.PI / 180) / view.zoom) * 180 / Math.PI; camera.updateProjectionMatrix();
  }
  // The blur of a camera that follows the car: the car stays sharp and everything else runs past it.
  const options = () => { const c = game.car, t = view.blur / 20; return game.options(view.blur > 0 ? [c.vx * t, 0, c.vz * t] : null); };

  function orbit(dx, dy) { view.turn -= dx; view.rise = clamp(view.rise + dy, -.1, 1.45); dirty = true; }
  function shift(dx, dy) { view.side = clamp(view.side - dx, -3, 3); view.up = clamp(view.up + dy, -.6, 2.5); dirty = true; }
  function near(k) { view.far = clamp(view.far * k, NEAR, FAR); dirty = true; }

  // ---------- Mouse and fingers ----------
  const pad = $('photo');
  // On an upright phone the page lies on its side, so the finger's directions are turned too.
  const spot = e => turned.matches ? { x: e.clientY, y: -e.clientX } : { x: e.clientX, y: e.clientY };
  pad.addEventListener('pointerdown', e => { if (e.target !== pad) return; e.preventDefault(); document.activeElement?.blur?.(); try { pad.setPointerCapture(e.pointerId); } catch { /* the finger is already gone */ } fingers.set(e.pointerId, spot(e)); });
  pad.addEventListener('pointermove', e => {
    const was = fingers.get(e.pointerId); if (!was) return; const now = spot(e), dx = now.x - was.x, dy = now.y - was.y, metre = view.far / view.zoom / document.body.offsetHeight;
    const other = [...fingers].find(([id]) => id !== e.pointerId)?.[1]; fingers.set(e.pointerId, now);
    if (other) { const gap = p => Math.max(20, Math.hypot(p.x - other.x, p.y - other.y)); near(gap(was) / gap(now)); shift(dx / 2 * metre, dy / 2 * metre); }
    else if (e.buttons & 6 || e.shiftKey) shift(dx * metre, dy * metre); else orbit(dx * .006 / Math.max(1, view.zoom * .7), dy * .005 / Math.max(1, view.zoom * .7));
  });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(ev, e => fingers.delete(e.pointerId));
  pad.addEventListener('contextmenu', e => { if (!e.target.closest('img')) e.preventDefault(); });
  pad.addEventListener('wheel', e => { if (e.target !== pad) return; e.preventDefault(); near(Math.exp(clamp(e.deltaY * (e.deltaMode ? 30 : 1), -120, 120) * .0015)); }, { passive: false });
  const KEYS = { ArrowLeft: () => orbit(.06, 0), ArrowRight: () => orbit(-.06, 0), ArrowUp: () => orbit(0, .04), ArrowDown: () => orbit(0, -.04), Equal: () => near(.93), NumpadAdd: () => near(.93), Minus: () => near(1.07), NumpadSubtract: () => near(1.07) };

  // ---------- Saving ----------
  const wide = () => { const w = document.body.offsetWidth, h = document.body.offsetHeight, long = coarse.matches ? 1920 : 2560; return Math.round(w >= h ? long : long * w / h); };
  let url = null;
  function hold(blob) { if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(blob); $('shot-img').src = url; $('shot').hidden = false; $('shot-close').focus({ preventScroll: true }); }
  function drop() { $('shot').hidden = true; $('shot-img').removeAttribute('src'); if (url) URL.revokeObjectURL(url); url = null; }
  $('shot-close').addEventListener('click', () => { drop(); $('photo-save').focus({ preventScroll: true }); });
  async function save() {
    if (!open || busy || !$('shot').hidden) return; busy = true; $('photo-save').disabled = true;
    try {
      place(); const canvas = graphics.shoot(wide(), options()); dirty = true;
      const blob = await new Promise((yes, no) => canvas.toBlob(b => b ? yes(b) : no(new Error('No picture')), 'image/jpeg', .93)), d = new Date(), two = n => String(n).padStart(2, '0');
      const filename = `rocket-racing-${game.name()}-${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}.jpg`;
      if (asked && !saver) await Promise.race([asked, new Promise(r => setTimeout(r, 1200))]);
      if (saver) {
        try { await saver.save({ filename, data: blob }); game.note('Picture saved', 2500); }
        catch (e) { if (e?.code === 'declined') game.note('Not saved'); else if (e?.code === 'rate_limited') game.note('Wait a moment, then save again', 2500); else { console.warn(e); if (open) hold(blob); } }
      } else if (asked) { if (open) hold(blob); }                 // no saving here: the picture is shown, and the browser's own menu saves it
      else { const a = document.createElement('a'), u = URL.createObjectURL(blob); a.href = u; a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(u), 10000); game.note('Picture saved', 2500); }
    } catch (e) { console.error(e); game.note('The picture could not be made. Try again.', 3000); }
    busy = false; $('photo-save').disabled = false;
  }
  $('photo-save').addEventListener('click', save); $('photo-back').addEventListener('click', () => game.pause()); $('photo-again').addEventListener('click', frameUp);

  return {
    get open() { return open; }, view, save, orbit, near, shift,
    // Called with true when the screen opens and false when it closes.
    show(on) {
      if (on === open) return; open = on; fingers.clear();
      if (on) { lens = camera.fov; game.clean(true); frameUp(); } else { drop(); game.clean(false); camera.fov = lens; camera.updateProjectionMatrix(); graphics.cut(); }
    },
    redraw() { dirty = true; },
    frame() { if (!dirty && ++idle % 30) return; dirty = false; place(); graphics.render(0, options()); },
    key(e) { if (e.target.matches?.('input') || !$('shot').hidden) return; const go = KEYS[e.code]; if (go) { e.preventDefault(); go(); } else if (e.code === 'Enter' && !e.repeat) save(); },
    // Right stick or left stick goes round the car, the triggers go nearer and further.
    stick(x, y, closer) { const dead = v => Math.abs(v) < .15 ? 0 : v; x = dead(x); y = dead(y); if (x || y) orbit(-x * .035, y * .025); if (Math.abs(closer) > .05) near(1 - closer * .025); },
  };
}
