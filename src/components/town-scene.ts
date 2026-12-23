// Draws the town with WebGL 2: one shadow pass, one color pass. Loaded by town.tsx after the first paint.
import type { StructureId } from '@/lib/town';
import { AT, VERTEX, blend, burst, cars, drive, mix, moving, people, structure, world, type Dust } from '@/lib/town-mesh';

type Damage = Record<StructureId, number>;
type Options = { damage: Damage; seen: number; tags: Record<string, HTMLElement | null>; onPick?: (id: StructureId) => void; /** Shows one structure up close, with no controls along the top. */ focus?: StructureId };
export type Scene = NonNullable<ReturnType<typeof createTown>>;

const IDS = Object.keys(AT) as StructureId[];
const IDLE_MS = 48, DANCE_MS = 32; // at rest the town draws 20 times a second, and 30 while someone dances
const HOME = { angle: .52, pitch: .62, zoom: 1, x: 0, z: -1 }, PLAN = { ...HOME, angle: 0, pitch: 1.5707 }, TALL = { ...HOME, pitch: .85, zoom: 1.5 };
const SHADOW = 2048;

const LIGHT = 'const vec3 LB=normalize(vec3(-.52,.78,.5));vec3 toL(vec3 p){vec3 r=normalize(cross(vec3(0,1,0),LB)),u=cross(LB,r);return vec3(dot(r,p),dot(u,p),-dot(LB,p))/27.;}';
const SHADOW_VERTEX = `in vec3 p;${LIGHT}void main(){gl_Position=vec4(toL(p),1);}`;
const VERTEX_SHADER = 'in vec3 p;in vec3 c;in float e;uniform vec3 R,U,B,T;uniform vec4 V;out vec3 w,k;out float m;void main(){vec3 q=p-T;gl_Position=vec4(dot(R,q)*V.x+V.z,dot(U,q)*V.y+V.w,-dot(B,q)/90.,1);w=p;k=c;m=e;}';
const FRAGMENT_SHADER = `in vec3 w,k;in float m;uniform vec3 B;uniform float N;uniform sampler2DShadow D;out vec4 o;${LIGHT}void main(){
  vec3 n=normalize(cross(dFdx(w),dFdy(w)));if(dot(n,B)<0.)n=-n;float l=max(dot(n,LB),0.);
  vec3 s=toL(w+n*.09)*.5+.5;float h=0.;for(int i=0;i<4;i++)h+=texture(D,vec3(s.xy+vec2(float(i&1)-.5,float(i>>1)-.5)/1400.,s.z-.0012));h*=.25;
  if(s.x<0.||s.x>1.||s.y<0.||s.y>1.)h=1.;
  vec3 day=k*(vec3(.50,.57,.66)+.1*n.y+vec3(.62,.54,.40)*l*h);vec3 ngt=k*(vec3(.13,.20,.33)+.05*n.y+vec3(.12,.17,.26)*l*h);
  o=vec4(mix(mix(day,ngt,N),vec3(1.,.82,.40),min(1.,N*1.5)*min(1.,m)),1);}`;

// The light last drawn, kept between visits to Today so a repair is seen happening.
let lastDamage: Damage | null = null;

function program(gl: WebGL2RenderingContext, vertex: string, fragment: string) {
  const p = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, '#version 300 es\nprecision highp float;precision highp sampler2DShadow;\n' + source);
    gl.compileShader(s); gl.attachShader(p, s); gl.deleteShader(s);
  }
  ['p', 'c', 'e'].forEach((name, i) => gl.bindAttribLocation(p, i, name));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('The town could not be drawn: ' + gl.getProgramInfoLog(p));
  return p;
}

function renderer(canvas: HTMLCanvasElement, gl: WebGL2RenderingContext) {
  const depth = program(gl, SHADOW_VERTEX, 'void main(){}'), color = program(gl, VERTEX_SHADER, FRAGMENT_SHADER);
  const [R, U, B, T, V, N] = ['R', 'U', 'B', 'T', 'V', 'N'].map((n) => gl.getUniformLocation(color, n));
  const texture = gl.createTexture(), frame = gl.createFramebuffer();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, SHADOW, SHADOW, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, texture, 0);
  gl.drawBuffers([gl.NONE]); gl.enable(gl.DEPTH_TEST);

  const parts = new Map<string, { array: WebGLVertexArrayObject; buffer: WebGLBuffer; count: number }>();
  const all = () => { for (const p of parts.values()) { gl.bindVertexArray(p.array); gl.drawArrays(gl.TRIANGLES, 0, p.count); } };
  return {
    upload(name: string, vertices: number[]) {
      let p = parts.get(name);
      if (!p) {
        p = { array: gl.createVertexArray(), buffer: gl.createBuffer(), count: 0 };
        parts.set(name, p);
        gl.bindVertexArray(p.array); gl.bindBuffer(gl.ARRAY_BUFFER, p.buffer);
        [[3, 0], [3, 12], [1, 24]].forEach(([size, offset], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, gl.FLOAT, false, VERTEX * 4, offset); });
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, p.buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.DYNAMIC_DRAW);
      p.count = vertices.length / VERTEX;
    },
    draw(basis: { r: number[]; u: number[]; b: number[]; t: number[] }, view: number[], night: number) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame); gl.viewport(0, 0, SHADOW, SHADOW); gl.clear(gl.DEPTH_BUFFER_BIT); gl.useProgram(depth); all();
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height);
      const [r, g, b] = blend(0x127a80, 0x062b35, night);
      gl.clearColor(r, g, b, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.useProgram(color);
      gl.uniform3fv(R, basis.r); gl.uniform3fv(U, basis.u); gl.uniform3fv(B, basis.b); gl.uniform3fv(T, basis.t); gl.uniform4fv(V, view); gl.uniform1f(N, night);
      all();
    },
    free() {
      for (const p of parts.values()) { gl.deleteVertexArray(p.array); gl.deleteBuffer(p.buffer); }
      gl.deleteTexture(texture); gl.deleteFramebuffer(frame); gl.deleteProgram(depth); gl.deleteProgram(color);
      gl.getExtension('WEBGL_lose_context')?.loseContext(); // phones allow only a few live contexts
    },
  };
}

/** Null when WebGL 2 is missing. `onLost` runs if the drawing context goes away later. */
export function createTown(onLost: () => void) {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false });
  if (!gl) return null;
  const paint = renderer(canvas, gl);
  paint.upload('world', world());

  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const off = new AbortController(), on = { signal: off.signal };
  const fleet = cars(), dust: Dust[] = [], dancing: Partial<Record<StructureId, number>> = {}, pointers = new Map<number, [number, number]>();
  let host: HTMLElement | null = null, o: Options, plan = false, full = false, visible = true, raf = 0, last = 0, drawn = 0, moved = 0, posed = -1, placed = '', quiet = 0;
  let damage: Damage, night = 0, scale = 1, basis = { r: [1, 0, 0], u: [0, 1, 0], b: [0, 0, 1], t: [0, 1.5, 0] }, center = [0, 0];
  const want = { ...HOME }, cam = { ...HOME };
  const target = () => (IDS.some((id) => o.damage[id] > 0) ? .58 : .9); // dusk while something is due, night once every lamp is on

  const top = () => (o.focus ? 0 : 44); // the controls along the top

  function lens() {
    const w = host!.clientWidth, h = host!.clientHeight, { angle: a, pitch: p } = cam;
    const ca = Math.cos(a), sa = Math.sin(a), cp = Math.cos(p), sp = Math.sin(p);
    basis = { r: [ca, 0, -sa], u: [-sp * sa, cp, -sp * ca], b: [sa * cp, sp, ca * cp], t: [cam.x, 1.5, cam.z] };
    scale = Math.min(w / 41, (h - top()) / (plan ? 41 : 30)) * cam.zoom;
    center = [w / 2, h / 2 + top() / 2];
    return [scale * 2 / w, scale * 2 / h, 0, 1 - center[1] / h * 2];
  }
  const project = (p: number[]) => {
    const q = p.map((v, i) => v - basis.t[i]), dot = (a: number[]) => a[0] * q[0] + a[1] * q[1] + a[2] * q[2];
    return [center[0] + dot(basis.r) * scale, center[1] - dot(basis.u) * scale];
  };
  /** Puts each marker over its structure, then pushes apart any that would share a tap area. */
  function placeTags() {
    const w = host!.clientWidth, h = host!.clientHeight, view = [w, h, scale, cam.angle, cam.pitch, cam.x, cam.z].map((n) => n.toFixed(4)).join();
    if (view === placed) return; // the view has not moved, so neither have they
    placed = view;
    const at = IDS.map((id) => project(AT[id]));
    for (let k = 0; k < 14; k++) {
      for (let i = 0; i < at.length; i++) for (let j = 0; j < i; j++) {
        const dx = at[i][0] - at[j][0], dy = at[i][1] - at[j][1], gap = Math.hypot(dx, dy) || 1, push = (46 - gap) / 2;
        if (push > 0) { at[i][0] += dx / gap * push; at[i][1] += dy / gap * push; at[j][0] -= dx / gap * push; at[j][1] -= dy / gap * push; }
      }
      for (const p of at) { p[0] = Math.min(w - 24, Math.max(24, p[0])); p[1] = Math.min(h - 24, Math.max(top() + 24, p[1])); }
    }
    IDS.forEach((id, i) => { const el = o.tags[id]; if (el) el.style.transform = `translate(${at[i][0].toFixed(1)}px, ${at[i][1].toFixed(1)}px) translate(-50%, -50%)`; });
  }

  function render(ms: number, dt: number) {
    const calm = motion.matches, t = calm ? 0 : ms / 1000, ease = (rate: number) => (calm ? 1 : 1 - Math.exp(-dt * rate));
    for (const k of ['angle', 'pitch', 'zoom', 'x', 'z'] as const) cam[k] = mix(cam[k], want[k], ease(5));
    night = mix(night, target(), ease(1.6));
    for (const id of IDS) if (dancing[id] && (dancing[id] -= dt) <= 0) { delete dancing[id]; posed = -1; }
    // Residents and the dam's leaks move about 10 times a second, which is plenty for fanning and yawning, and every frame when someone dances.
    const pose = calm || posed < 0 || t - posed > .08 || Object.keys(dancing).length > 0;
    for (const id of IDS) {
      const goal = o.damage[id], still = damage[id] === goal;
      if (still && !(id === 'dam' && goal > .04 && !calm && pose)) continue; // the dam's leaks keep moving
      damage[id] = mix(damage[id], goal, ease(2.6));
      if (Math.abs(damage[id] - goal) < .004) damage[id] = goal;
      paint.upload(id, structure(id, damage[id], t, o.seen));
    }
    lastDamage = { ...damage };
    if (!calm) drive(fleet, dust, dt, damage.bridge);
    paint.upload('moving', moving(fleet, dust, t));
    if (pose) { paint.upload('people', people(o.damage, dancing, t, o.focus)); posed = t; }
    const view = lens(); // sets the basis too
    paint.draw(basis, view, night);
    placeTags();
  }

  const busy = () => pointers.size > 0 || dust.length > 0 || IDS.some((id) => damage[id] !== o.damage[id]) || Math.abs(cam.zoom - want.zoom) + Math.abs(cam.angle - want.angle) + Math.abs(cam.pitch - want.pitch) > .004;
  function frame(ms: number) {
    raf = 0;
    if (motion.matches || busy() || ms > quiet && ms - drawn >= (Object.keys(dancing).length ? DANCE_MS : IDLE_MS)) {
      render(ms, last ? Math.min(.1, (ms - last) / 1000) : 0);
      last = drawn = ms;
    }
    if (!motion.matches) wake(); // reduced motion: one still frame until something changes
  }
  /** Asks for a frame, unless the town is off screen, in a hidden tab or already waiting for one. */
  function wake() { if (host && visible && !document.hidden && !raf) raf = requestAnimationFrame(frame); }
  function resize() {
    const r = Math.min(devicePixelRatio || 1, 2);
    canvas.width = host!.clientWidth * r; canvas.height = host!.clientHeight * r;
    if (canvas.width && canvas.height) render(last, 0); // resizing clears the canvas, so draw before it is shown
  }
  const seen = new IntersectionObserver(([e]) => { visible = e.isIntersecting; last = 0; wake(); });
  const sized = new ResizeObserver(resize);

  /** The residents of a structure dance for a few seconds. Not under reduced motion. */
  const cheer = (id: StructureId) => { if (!motion.matches) dancing[id] = 3; };
  const home = () => (plan ? PLAN : full && host!.clientHeight > host!.clientWidth ? TALL : HOME);
  const zoomBy = (k: number) => { want.zoom = Math.min(3, Math.max(1, want.zoom * k)); pan(0, 0); wake(); };
  /** Moves the view by screen pixels. Only a zoomed-in town can move, so it never gets lost. */
  function pan(dx: number, dy: number) {
    const reach = Math.min(16, 12 * (want.zoom - 1)), s = Math.sin(want.angle), c = Math.cos(want.angle), x = -dx / scale, z = -dy / scale / Math.sin(want.pitch);
    want.x = Math.min(reach, Math.max(-reach, want.x + x * c + z * s)); want.z = Math.min(HOME.z + reach, Math.max(HOME.z - reach, want.z - x * s + z * c));
  }
  const middle = () => { const p = [...pointers.values()]; return [(p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2, Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1])]; };

  canvas.addEventListener('webglcontextlost', () => { destroy(); onLost(); }, on);
  motion.addEventListener('change', wake, on);
  // The town holds still while the page scrolls, so a slow phone spends its time on the scroll.
  document.addEventListener('scroll', () => { quiet = performance.now() + 150; }, { ...on, capture: true, passive: true });
  document.addEventListener('visibilitychange', () => { last = 0; wake(); }, on);
  canvas.addEventListener('pointerdown', (e) => { if (!pointers.size) moved = 0; pointers.set(e.pointerId, [e.clientX, e.clientY]); canvas.setPointerCapture(e.pointerId); wake(); }, on);
  canvas.addEventListener('pointermove', (e) => {
    const from = pointers.get(e.pointerId);
    if (!from) return;
    const dx = e.clientX - from[0], dy = e.clientY - from[1];
    moved += Math.abs(dx) + Math.abs(dy);
    if (pointers.size === 2) {
      const a = middle(); pointers.set(e.pointerId, [e.clientX, e.clientY]); const b = middle();
      if (a[2] > 0) zoomBy(b[2] / a[2]);
      pan(b[0] - a[0], b[1] - a[1]);
    } else {
      pointers.set(e.pointerId, [e.clientX, e.clientY]);
      if (plan) pan(dx, dy);
      else { want.angle -= dx * .007; if (full || e.pointerType === 'mouse') pan(0, dy); } // in the card, a finger's vertical swipe belongs to the page
    }
    wake();
  }, on);
  const release = (e: PointerEvent) => {
    const tap = pointers.size === 1 && moved < 8 && e.type === 'pointerup';
    if (!pointers.delete(e.pointerId) || !tap) return;
    const box = canvas.getBoundingClientRect();
    const near = IDS.map((id) => { const p = project([AT[id][0], AT[id][1] / 2 + .5, AT[id][2]]); return { id, far: Math.hypot(p[0] - e.clientX + box.left, p[1] - e.clientY + box.top) }; }).sort((a, b) => a.far - b.far)[0];
    if (near.far < Math.max(32, scale * 2.6)) o.onPick?.(near.id);
  };
  canvas.addEventListener('pointerup', release, on);
  canvas.addEventListener('pointercancel', release, on);
  // A trackpad pinch arrives as a wheel event with ctrlKey. A plain wheel scrolls the page, or zooms when there is no page to scroll.
  const wheel = (e: WheelEvent) => { if (!e.ctrlKey && !full) return; e.preventDefault(); zoomBy(Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .002))); };

  function destroy() {
    if (off.signal.aborted) return;
    off.abort(); cancelAnimationFrame(raf); seen.disconnect(); sized.disconnect();
    host = null; canvas.remove(); paint.free();
  }

  return {
    /** Draws the first frame at once, so the town replaces the plain card without a blank. */
    mount(el: HTMLElement, options: Options) {
      host = el; o = options;
      if (o.focus) { Object.assign(want, { zoom: 2.4, x: AT[o.focus][0], z: AT[o.focus][2] }); Object.assign(cam, want, { zoom: 1.8 }); }
      damage = motion.matches || !lastDamage || o.focus ? { ...o.damage } : { ...lastDamage };
      night = target();
      for (const id of IDS) {
        paint.upload(id, structure(id, damage[id], 0, o.seen));
        if (!motion.matches && damage[id] - o.damage[id] > .05) dust.push(...burst(id));
        if (damage[id] > 0 && !o.damage[id]) cheer(id);
      }
      host.addEventListener('wheel', wheel, { ...on, passive: false }); // on the box, so it also works over a pin
      host.prepend(canvas); resize(); seen.observe(host); sized.observe(host); wake();
    },
    celebrate(id: StructureId) { if (!motion.matches) { dust.push(...burst(id)); cheer(id); wake(); } },
    update(next: Pick<Options, 'damage' | 'seen'>) { posed = -1; for (const id of IDS) if (o.damage[id] > 0 && !next.damage[id]) cheer(id); o = { ...o, ...next }; wake(); },
    setPlan(on: boolean) { plan = on; Object.assign(want, home()); wake(); },
    /** Call once the box has its new size: an upright phone starts closer, or the town would be a small strip in the sea. */
    setFull(on: boolean) { full = on; Object.assign(want, home()); wake(); },
    turn(by: number) { if (!plan) want.angle += by; wake(); },
    zoomBy,
    destroy,
  };
}
