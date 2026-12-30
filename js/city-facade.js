// One material for every building front. Each wall carries its size in metres, a style and a seed,
// and the shader draws recessed windows, lit rooms, shop fronts, brick and plaster from those.
import * as THREE from 'three';

export const STYLE = { plaster: 0, shutters: 1, brick: 2, modern: 3, tower: 4, wood: 5, nouveau: 6, eclectic: 7, factory: 8, clad: 9, glass: 10 };
export const BAY = [2.7, 3.1, 2.9, 3.6, 1.8, 2.4, 2.9, 2.5, 4.2, 3.6, 1.8], FLOOR = 3.25, GROUND = 4.3;
export const baysOf = (style, width) => Math.max(1, Math.round(width / BAY[style]));

export class Walls {
  constructor() { this.p = []; this.n = []; this.c = []; this.w = []; this.s = []; this.i = []; }
  // A wall from (ax, az) to (bx, bz). Its front looks towards +z when it runs along +x.
  // `base` and `high` are the foot and the height of the whole front, for a wall that is only a part of it.
  wall(ax, az, bx, bz, y0, y1, style, seed, col, shop, base = y0, high = y1 - y0) {
    const len = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / len, nz = (bx - ax) / len, k = this.p.length / 3;
    for (const [x, z, u] of [[ax, az, 0], [bx, bz, len]]) for (const y of [y0, y1]) {
      this.p.push(x, y, z); this.n.push(nx, 0, nz); this.c.push(...col); this.w.push(u, y - base, len, high); this.s.push(style, seed, shop);
    }
    this.i.push(k, k + 2, k + 3, k, k + 3, k + 1);
  }
  box(x0, x1, z0, z1, y0, y1, style, seed, col, shop = [0, 0, 0, 0]) {   // shop flags: +z, +x, -z, -x
    this.wall(x0, z1, x1, z1, y0, y1, style, seed, col, shop[0]); this.wall(x1, z1, x1, z0, y0, y1, style, seed + .13, col, shop[1]);
    this.wall(x1, z0, x0, z0, y0, y1, style, seed + .29, col, shop[2]); this.wall(x0, z0, x0, z1, y0, y1, style, seed + .41, col, shop[3]);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    for (const [name, data, size] of [['position', this.p, 3], ['normal', this.n, 3], ['color', this.c, 3], ['wall', this.w, 4], ['look', this.s, 3]]) g.setAttribute(name, new THREE.Float32BufferAttribute(data, size));
    g.setIndex(this.i); return g;
  }
}

const HEAD = `
  varying vec4 vWall; varying vec3 vLook, vWorld, vFace;
  float h1(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1,0)), f.x), mix(h1(i + vec2(0,1)), h1(i + vec2(1,1)), f.x), f.y); }
  float bowed(vec2 p, vec2 c, vec2 h, float rise, vec2 w){ vec2 q = vec2((p.x - c.x) / h.x, max(0., p.y - c.y - h.y + rise) / rise); float e = max(w.x, w.y) * 1.6 / min(h.x, rise); return 1. - smoothstep(1. - e, 1. + e, length(q)) ; }
  float inBox(vec2 p, vec2 c, vec2 h, vec2 w){ vec2 d = h - abs(p - c); vec2 a = smoothstep(-w, w, d); return a.x * a.y; }
`;
const BODY = `
  vec2 uv = vWall.xy; float kind = floor(vLook.x + .5), style = kind < 4.5 ? kind : kind > 9.5 ? 4. : kind > 8.5 ? 3. : 0., seed = floor(vLook.y * 97.) + floor(vLook.x + .5) * 7., shop = vLook.z;
  vec2 fw = max(fwidth(uv), vec2(1e-4)) * .7;
  vec3 face = normalize(vFace), along = vec3(face.z, 0., -face.x), ray = normalize(vWorld - cameraPosition);
  vec2 slope = vec2(dot(ray, along), ray.y) / max(.12, -dot(ray, face));   // shift per metre of depth
  vec3 tint = diffuseColor.rgb; float glass = 0., wet = 0.; vec3 glow = vec3(0.); vec3 lean = vec3(0.);
  float far = smoothstep(.12, .6, max(fw.x, fw.y));

  // Plaster stains, rain streaks and brick courses.
  float stain = vn(uv * .35 + seed * 3.1) * .6 + vn(uv * vec2(1.7, .22) + seed) * .4;
  tint *= .80 + .34 * stain; tint *= 1. - .28 * smoothstep(1.2, 0., uv.y);
  if (style == 2.) {
    float row = floor(uv.y / .085); vec2 b = vec2(uv.x / .25 + mod(row, 2.) * .5, uv.y / .085), f = fract(b);
    float joint = max(step(f.x, .05), step(f.y, .14)), keep = 1. - smoothstep(.01, .05, fw.y);
    tint *= mix(.95, (.78 + .4 * h1(floor(b) + seed)) * mix(1., 1.5, joint), keep);
  }
  if (kind == 5.) {                      // boards, with paler ones at the corners
    float row = floor(uv.y / .17), up = fract(uv.y / .17), keep = 1. - smoothstep(.02, .09, fw.y);
    tint *= mix(.93, (.88 + .2 * h1(vec2(row, seed + floor(uv.x / 3.7 + h1(vec2(row, 3.)))))) * (1. - .5 * step(up, .13)), keep);
    tint = mix(tint, min(tint * 1.7 + .08, vec3(.7)), step(min(uv.x, vWall.z - uv.x), .17));
    tint = mix(tint, vec3(.16, .15, .14), step(uv.y, .55));
  }
  if (kind == 6. || kind == 7.) {        // courses of stone low down
    float low = step(uv.y, kind == 6. ? 4.02 : 7.3), row = uv.y / .46, keep = 1. - smoothstep(.02, .12, fw.y); vec2 b = vec2(uv.x / .95 + mod(floor(row), 2.) * .5, row);
    float joint = max(step(fract(b.y), .11), step(fract(b.x), .05) * step(uv.y, 4.02)); tint *= 1. + low * keep * (.12 * h1(floor(b) + seed) - .06 - .34 * joint);
  }
  if (kind == 8.) { float row = floor(uv.y / .085), keep = 1. - smoothstep(.01, .05, fw.y); tint *= mix(1., .82 + .34 * h1(vec2(floor(uv.x / .25 + mod(row, 2.) * .5), row)), keep); }
  if (kind == 9.) { float row = floor(uv.y / .62), keep = 1. - smoothstep(.05, .22, fw.y); tint *= 1. + keep * (.14 * h1(vec2(row, floor(uv.x / 4.1 + h1(vec2(row, seed))))) - .07 - .22 * step(fract(uv.y / .62), .08));
    vec2 q = vec2(fract(uv.x / 10.8) * 10.8 - 5.4, uv.y - vWall.w * .62); float slot = inBox(q, vec2(0.), vec2(.75, 1.5), fw); tint = mix(tint, vec3(.03, .04, .05), slot * step(7., uv.y)); }
  bool ground = uv.y < ${GROUND.toFixed(2)};
  float roomSeed = seed;
  if (ground && shop > .5) {
    // Shop fronts: tall panes with a lit room behind.
    float n = max(1., floor(vWall.z / 4.6 + .5)), bw = vWall.z / n, cell = floor(uv.x / bw);
    vec2 c = vec2((cell + .5) * bw, 1.72), h = vec2(bw * .5 - .28, 1.42); roomSeed += floor(cell / 2.) * 3.;
    float hole = inBox(uv, c, h, fw); vec2 p = uv + slope * .22; float pane = inBox(p, c, h, fw) * hole;
    float open = step(.22, h1(vec2(roomSeed, 5.)));
    vec3 dark = mix(vec3(.035, .04, .045), vec3(.11, .05, .03), step(.5, h1(vec2(roomSeed, 9.))));
    tint = mix(dark * (1. + .5 * step(uv.y, .3)), tint, step(3.95, uv.y));
    float bars = max(1. - smoothstep(.03, .03 + fw.x, abs(p.x - c.x + bw * .2)), 1. - smoothstep(.025, .025 + fw.y, abs(p.y - 2.55)));
    tint = mix(tint, dark * .7, hole); glass = pane * (1. - bars);
    vec2 q = uv + slope * 2.2; float level = floor(q.y * 1.7 + .2), up = fract(q.y * 1.7 + .2), slot = floor(q.x * (3.5 + 3. * h1(vec2(level, roomSeed)))), goods = h1(vec2(slot, level) + roomSeed), shelf = step(.90, up);
    float gone = step(.35 + .5 * fract(goods * 5.1), up) * (1. - shelf);
    vec3 lamp = mix(vec3(1., .66, .34), vec3(.80, .88, 1.), step(.72, h1(vec2(roomSeed, 2.))));
    vec3 item = mix(vec3(.42, .33, .25), vec3(goods, fract(goods * 7.3), fract(goods * 13.7)), .38) * (.35 + .5 * fract(goods * 3.3)); item = mix(item, vec3(.30, .26, .22), gone);
    item = mix(item, vec3(.30, .26, .22), far * .6);
    glow = lamp * open * (.30 + .75 * smoothstep(.2, 3., q.y)) * mix(item, vec3(.42), max(shelf, step(2.3, q.y))) * 1.7;
    glow += lamp * open * 2.2 * step(2.75, q.y) * step(q.y, 2.9) * step(fract(q.x * .7), .55);
    glow *= .55 + .45 * smoothstep(0., .5, h.x - abs(q.x - c.x) + 1.);
  } else {
    float first = shop > .5 ? ${GROUND.toFixed(2)} : 1., bay = kind > 4.5 ? (kind < 5.5 ? 2.4 : kind < 6.5 ? 2.9 : kind < 7.5 ? 2.5 : kind < 8.5 ? 4.2 : kind < 9.5 ? 3.6 : 1.8) : style < .5 ? 2.7 : style < 1.5 ? 3.1 : style < 2.5 ? 2.9 : style < 3.5 ? 3.6 : 1.8;
    float n = max(1., floor(vWall.z / bay + .5)), bw = vWall.z / n, fh = ${FLOOR.toFixed(2)};
    vec2 id = vec2(floor(uv.x / bw), floor((uv.y - first) / fh)); float top = floor((vWall.w - first - .4) / fh);
    vec2 h = style < 1.5 ? vec2(.60, .98) : style < 2.5 ? vec2(.72, .92) : style < 3.5 ? vec2(bw * .5 - .30, 1.05) : vec2(bw * .5 - .07, 1.42);
    if (kind > 4.5 && kind < 8.5) h = kind < 5.5 ? vec2(.50, .84) : kind < 6.5 ? vec2(.80, 1.02) : kind < 7.5 ? vec2(.55, 1.04) : vec2(1.45, 1.18);
    vec2 c = vec2((id.x + .5) * bw, first + id.y * fh + (style > 3.5 ? 1.62 : 1.78));
    float ok = step(first, uv.y) * step(id.y, top - .5) * (kind == 9. ? 0. : 1.);
    bool arch = kind == 8. || kind == 6. && (id.y > top - 1.5 && h1(vec2(seed, 8.)) > .45 || id.y < .5 && h1(vec2(seed, 9.)) > .7);
    float hole = inBox(uv, c, h, fw) * ok, deep = style > 3.5 ? .06 : .24; if (arch) hole *= bowed(uv, c, h, h.y * .55, fw); vec2 p = uv + slope * deep;
    float pane = inBox(p, c, h - .055, fw) * hole; if (arch) pane *= bowed(p, c, h - .055, h.y * .55, fw);
    float cross = style > 2.5 ? 1. - smoothstep(.03, .03 + fw.x, abs(p.x - c.x - h.x * .33)) : max(1. - smoothstep(.035, .035 + fw.x, abs(p.x - c.x)), 1. - smoothstep(.028, .028 + fw.y, abs(p.y - c.y - .38)));
    if (style > 3.5) cross = 0.;
    if (kind == 6.) cross = max(cross, (1. - smoothstep(.016, .016 + fw.x, abs(abs(p.x - c.x) - h.x * .5))) * step(c.y + .38, p.y));
    if (kind == 8.) { vec2 g = abs(fract((p - c) / vec2(.48, .47)) - .5); cross = max(1. - smoothstep(.04, .04 + fw.x * 2.1, .5 - g.x), 1. - smoothstep(.04, .04 + fw.y * 2.1, .5 - g.y)); }
    // Art nouveau: flat strips between the windows and patterned panels below them. Older fronts: a small roof over every window.
    if (kind == 6. && uv.y > first) {
      float strip = step(abs(uv.x - (floor(uv.x / bw + .5)) * bw), .24); tint *= 1. + .16 * strip;
      vec2 b = uv - vec2(c.x, c.y - h.y - .46); float panel = inBox(b, vec2(0.), vec2(h.x, .24), fw) * ok * step(.5, id.y), wave = sin(b.x * 9. + 2.4 * sin(b.y * 11. + seed)) * sin(b.y * 13. + seed);
      tint *= 1. + panel * (.18 + .30 * wave * (1. - far));
    }
    if (kind == 7.) {
      vec2 b = uv - vec2(c.x, c.y + h.y + .16); float even = mod(id.y, 2.), roof = inBox(b, vec2(0., .06), vec2(h.x + .24, .07), fw);
      float peak = even * step(.1, b.y) * smoothstep(-fw.y, fw.y, .1 + (h.x + .24 - abs(b.x)) * .42 - b.y);
      tint = mix(tint, min(tint * 1.35 + .04, vec3(.8)), max(roof, peak) * ok); tint *= 1. - .4 * inBox(b, vec2(0., -.05), vec2(h.x + .2, .04), fw) * ok;
    }
    // Surrounds, sills, shutters and floor lines.
    if (style < 2.5) {
      float edge = inBox(uv, c, h + vec2(.13, .15), fw) * ok; tint = mix(tint, kind == 5. ? vec3(.62, .60, .54) : kind == 8. ? tint * 1.12 : style == 2. ? vec3(.42, .37, .30) : min(tint * 1.45 + .05, vec3(.8)), edge);
      tint *= 1. - .45 * inBox(uv, c - vec2(0., h.y + .24), vec2(h.x + .2, .09), fw) * ok;
      tint = mix(tint, min(tint * 2.1 + .05, vec3(.75)), inBox(uv, c - vec2(0., h.y + .1), vec2(h.x + .2, .055), fw) * ok);
      tint *= 1. - .3 * inBox(uv, vec2(uv.x, first + id.y * fh + .02), vec2(1., .05), fw) * step(first + .5, uv.y);
    }
    if (style == 1.) {
      vec2 s = vec2(abs(uv.x - c.x) - h.x - .40, uv.y - c.y); float sh = inBox(s, vec2(0.), vec2(.29, h.y), fw) * ok * step(.25, h1(id + seed * 1.7));
      vec3 sc = h1(vec2(seed, 3.)) > .5 ? vec3(.035, .085, .065) : vec3(.05, .075, .12);
      tint = mix(tint, sc * (.7 + .5 * step(.4, fract(uv.y * 11.)) * (1. - far)), sh);
    }
    if (style == 3. && kind < 5.) tint = mix(tint, tint * .45, step(first, uv.y) * step(abs(uv.y - c.y), h.y) * (1. - hole) * .6);
    vec3 frame = style < 2.5 ? vec3(.55, .53, .49) : vec3(.03);
    tint = mix(tint, mix(tint * .45, frame, inBox(p, c, h, fw)), hole);
    glass = pane * (1. - cross * (1. - far));
    // Rooms: some are lit, with curtains and a brighter ceiling.
    float r = h1(id + seed * 2.3), on = step(style > 3.5 ? .58 : .60, r) * ok; vec2 q = uv + slope * 1.6;
    vec3 lamp = r > .93 ? vec3(.55, .72, 1.) : mix(vec3(1., .52, .20), vec3(1., .74, .46), h1(id * 1.7 + seed));
    float curtain = smoothstep(.45, .62, abs(p.x - c.x) / h.x) * step(style, 2.5) * step(.4, h1(id + 9.));
    float light = (.35 + .8 * smoothstep(-1., 1.2, q.y - c.y)) * (.65 + .35 * vn(q * 2.3 + seed)) * mix(1., .5, curtain);
    glow = lamp * on * light * (.7 + .9 * h1(id * 3.1 + seed)) * 1.15;
    if (style > 2.5) { float strip = step(abs(q.y - c.y - .62), .05) * step(fract(q.x * .55), .7); float desk = step(q.y, c.y - .35 - .3 * h1(vec2(floor(q.x * 1.3), seed))); glow *= (style > 3.5 ? .6 : .55) * (1. - .7 * desk) * (1. + 2.5 * strip * (1. - far)); }
    lean = vec3(h1(id + 21. + seed) - .5, h1(id + 43. + seed) - .5, 0.) * .035;
  }
  if (kind == 10.) {                     // a wall of blue glass: the bands between the floors are glass too
    float panes = max(step(fract(uv.x / 1.8), .035) * (1. - far), max(step(fract((uv.y - .3) / 1.62), .05), .0) * (1. - far)), blue = step(4.05, uv.y);
    tint = mix(tint, vec3(.10, .11, .12), blue * panes); glass = mix(glass, 1. - panes, blue); glow *= mix(1., .10, blue);
  }
  diffuseColor.rgb = mix(tint, kind == 10. ? vec3(.03, .075, .17) * (.8 + .4 * h1(floor(uv / vec2(1.8, 1.62)) + seed)) : vec3(.012, .016, .02), glass);
`;

export function facadeMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 wall; attribute vec3 look; varying vec4 vWall; varying vec3 vLook, vWorld, vFace;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vWall = wall; vLook = look; vWorld = (modelMatrix * vec4(position, 1.)).xyz; vFace = normal;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + HEAD)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + BODY)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .07, glass);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + (viewMatrix * vec4(along * lean.x + vec3(0., lean.y, 0.), 0.)).xyz * glass);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += glow * glass * min(1.1, .5 + .85 * skyNight);');
  };
  return m;
}
