const $ = s => document.querySelector(s);
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* Videos: play only while on screen; one button stops all motion */
let paused = still;
const videos = [...document.querySelectorAll('video')], button = $('.motion');
const onScreen = new Set();
const play = () => {
  for (const v of videos) (!paused && onScreen.has(v)) ? v.play().catch(() => {}) : v.pause();
  button.textContent = paused ? 'Play motion' : 'Pause motion';
};
const watch = new IntersectionObserver(es => {
  for (const e of es) e.isIntersecting ? onScreen.add(e.target) : onScreen.delete(e.target);
  play();
});
videos.forEach(v => watch.observe(v));
button.onclick = () => { paused = !paused; play(); wake(); };

/* Haloes to galaxies */
$('#reveal').oninput = e => e.target.parentNode.style.setProperty('--x', e.target.value + '%');

/* Cosmic time: [image, redshift, age of the Universe in billions of years] */
const times = [[16, 7.27], [18, 6.20], [20, 5.29], [23, 4.18], [27, 3.06], [32, 2.07], [37, 1.39], [63, 0]];
const age = z => 2 / 3 / Math.sqrt(.75) * Math.asinh(Math.sqrt(3) * (1 + z) ** -1.5) * 977.8 / 73;
$('.frames').innerHTML = times.map(([s, z]) => `<img src="images/z${s}.jpg" alt="The model universe at redshift ${z.toFixed(1)}">`).join('');
const showTime = () => {
  const n = +$('#redshift').value, z = times[n][1];
  [...$('.frames').children].forEach((im, i) => { im.style.opacity = i === n ? 1 : 0; im.ariaHidden = i !== n; });
  const text = z ? `Redshift ${z.toFixed(1)}, ${age(z).toFixed(1)} billion years after the Big Bang` : 'Today, redshift 0';
  $('output').textContent = text;
  $('#redshift').setAttribute('aria-valuetext', text);
};
$('#redshift').oninput = showTime;
showTime();

/* 3D box, drawn with WebGL from box-data.js */
let wake = () => {};
const canvas = $('#box');
const loadBox = new IntersectionObserver(es => {
  if (!es.some(e => e.isIntersecting)) return;
  loadBox.disconnect();
  const s = document.createElement('script');
  s.src = 'box-data.js';
  s.onload = startBox;
  document.body.append(s);
}, { rootMargin: '600px' });
loadBox.observe(canvas);

function startBox() {
  const gl = canvas.getContext('webgl', { antialias: false });
  if (!gl) { canvas.replaceWith('This browser cannot show the 3D box.'); return; }
  const bytes = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
  const shader = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, shader(gl.VERTEX_SHADER, `
    attribute vec3 p; attribute float s, c;
    uniform vec2 turn; uniform float dist, aspect, px, gal; varying vec4 col;
    void main() {
      vec3 q = p - .5;
      q = vec3(q.x*cos(turn.x)+q.z*sin(turn.x), q.y, -q.x*sin(turn.x)+q.z*cos(turn.x));
      q = vec3(q.x, q.y*cos(turn.y)-q.z*sin(turn.y), q.y*sin(turn.y)+q.z*cos(turn.y));
      float w = dist - q.z;
      gl_Position = vec4(q.x*2.2/aspect, q.y*2.2, w*.5, w);
      float size = gal > .5 ? .004 + .02*s*s : .014 + .09*s*s;
      gl_PointSize = w > .05 ? clamp(size*px/w, 1.5, 90.) : 0.;
      vec3 g = mix(vec3(1.,.34,.22), vec3(.5,.75,1.), smoothstep(.25,.75,c));
      col = gal > .5 ? vec4(g, .85) : vec4(mix(vec3(.36,.28,.75), vec3(.25,.6,.7), c), .28);
    }`));
  gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, `
    precision mediump float; varying vec4 col;
    void main() { float r = length(gl_PointCoord-.5)*2.; float a = max(0., 1.-r); gl_FragColor = vec4(col.rgb*col.a*a*a, 1.); }`));
  gl.linkProgram(prog); gl.useProgram(prog);
  const loc = n => gl.getUniformLocation(prog, n);
  const buffer = (data) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); return b; };
  const sets = [BOX.h, BOX.g].map(d => ({ n: d.n, p: buffer(new Uint16Array(bytes(d.p).buffer)), s: buffer(bytes(d.s)), c: buffer(bytes(d.c)) }));
  const bind = (name, buf, size, type) => { const a = gl.getAttribLocation(prog, name); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, size, type, true, 0, 0); };
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.clearColor(.02, .02, .04, 1);

  let yaw = .5, tilt = .25, dist = 1.65, held = false, seen = true, frame = 0, last = 0;
  const pointers = new Map();
  const draw = t => {
    frame = 0;
    const dt = Math.min(t - last, 50); last = t;
    const spinning = !paused && !held && seen;
    if (spinning) yaw += dt * .00006;
    const r = Math.min(devicePixelRatio, 2), w = Math.round(canvas.clientWidth * r), h = Math.round(canvas.clientHeight * r);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(loc('turn'), yaw, tilt); gl.uniform1f(loc('dist'), dist); gl.uniform1f(loc('aspect'), w / h); gl.uniform1f(loc('px'), h);
    sets.forEach((d, i) => {
      if (!$(i ? '#show-g' : '#show-h').checked) return;
      gl.uniform1f(loc('gal'), i);
      bind('p', d.p, 3, gl.UNSIGNED_SHORT); bind('s', d.s, 1, gl.UNSIGNED_BYTE); bind('c', d.c, 1, gl.UNSIGNED_BYTE);
      gl.drawArrays(gl.POINTS, 0, d.n);
    });
    if (spinning) wake();
  };
  wake = () => { if (!frame) frame = requestAnimationFrame(draw); };
  const zoom = f => { dist = Math.min(3.5, Math.max(.45, dist * f)); wake(); };
  const turn = (x, y) => { yaw += x; tilt = Math.max(-1.5, Math.min(1.5, tilt + y)); wake(); };

  canvas.onpointerdown = e => { canvas.setPointerCapture(e.pointerId); pointers.set(e.pointerId, [e.clientX, e.clientY]); held = true; };
  canvas.onpointermove = e => {
    const was = pointers.get(e.pointerId); if (!was) return;
    const gap = () => { const [a, b] = [...pointers.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
    const before = pointers.size === 2 ? gap() : 0;
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    if (before) zoom(before / Math.max(gap(), 1)); else turn((e.clientX - was[0]) * .006, (e.clientY - was[1]) * .006);
  };
  canvas.onpointerup = canvas.onpointercancel = e => { pointers.delete(e.pointerId); held = pointers.size > 0; wake(); };
  canvas.onkeydown = e => {
    const k = { ArrowLeft: [-.1, 0], ArrowRight: [.1, 0], ArrowUp: [0, -.1], ArrowDown: [0, .1] }[e.key];
    if (k) { e.preventDefault(); turn(...k); } else if (e.key === '+' || e.key === '=') zoom(.85); else if (e.key === '-') zoom(1.18);
  };
  $('#zoom-in').onclick = () => zoom(.8); $('#zoom-out').onclick = () => zoom(1.25);
  $('#show-h').onchange = $('#show-g').onchange = wake;
  const view = new IntersectionObserver(es => { seen = es.at(-1).isIntersecting; wake(); }); view.observe(canvas);
  const size = new ResizeObserver(wake); size.observe(canvas);
  wake();
}
