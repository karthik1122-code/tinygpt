// The sky. One small shader: three colours, clouds, stars, a moon, rain and fog, all blended slowly towards whatever the words say.
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
/** top, middle, horizon, clouds; then cover, stars; night means white text. */
export const SKIES = {
  open: ['#5fa8ff', '#a8cdff', '#f6e4ff', '#ffffff', .52, 0], dawn: ['#8ea6f2', '#dfb4ec', '#ffe0ea', '#fff3f8', .5, .1], sunrise: ['#7cb2f8', '#ffc3dc', '#fff2cf', '#fff7f2', .55, 0], noon: ['#3c93f7', '#86c3ff', '#dcf0ff', '#ffffff', .46, 0], winter: ['#9fbfe4', '#cfe0f1', '#f5f9fd', '#ffffff', .68, 0],
  dusk: ['#3b3994', '#9a55b4', '#c9558f', '#cf86cc', .52, .35, 1], dark: ['#11174a', '#313d90', '#7d79c6', '#5b5fae', .48, .75, 1], midnight: ['#050822', '#101a52', '#2c3f8e', '#2f3a7c', .4, 1, 1], storm: ['#1d2b38', '#435b69', '#6d878f', '#5d7380', .86, 0, 1],
};
const WHEN = [['midnight', 'midnight'], ['before the storm', 'storm'], ['after dark', 'dark'], ['dusk', 'dusk'], ['noon', 'noon'], ['sunrise', 'sunrise'], ['dawn', 'dawn'], ['winter', 'winter']];
export function read(text, fixed) {
  const t = ' ' + text.toLowerCase(), has = w => new RegExp(`\\b${w}`).test(t), name = fixed || WHEN.find(([w]) => t.includes(w))?.[1] || 'open', s = SKIES[name];
  return { name, night: !!s[6], v: [...hex(s[0]), ...hex(s[1]), ...hex(s[2]), ...hex(s[3]), Math.min(.95, s[4] + (has('cloud') ? .2 : 0)), Math.min(1, s[5] + (has('stars?\\b') && s[6] ? .3 : 0)), has('moon') || has('planet') ? 1 : 0, has('rain') ? 1 : 0, has('fog') ? 1 : 0, has('wind\\b') ? 1 : 0], css: `linear-gradient(${s[0]},${s[1]} 55%,${s[2]})` };
}
const F = `precision highp float;uniform vec2 r;uniform float t,cv,st,mo,ra,fo;uniform vec3 a,b,c,d;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){float s=0.,w=.5;for(int i=0;i<5;i++){s+=w*n(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.1;w*=.5;}return s;}
void main(){vec2 u=gl_FragCoord.xy/r;float q=r.x/r.y;vec2 p=vec2(u.x*q,u.y);vec3 k=mix(c,b,smoothstep(0.,.48,u.y));k=mix(k,a,smoothstep(.4,1.,u.y));
vec2 g=p*70.,id=floor(g);float s=h(id);vec2 o=fract(g)-.5-.3*vec2(h(id+7.)-.5,h(id+3.)-.5);float tw=.6+.4*sin(t*1.7+s*60.);k+=st*step(.93,s)*smoothstep(.11*s,0.,length(o))*tw*smoothstep(.2,.8,u.y);
vec2 m=p-vec2(q*.84,.77);float ml=length(m),disc=smoothstep(.066,.0635,ml);float cr=.86+.14*fb(m*22.+9.);k+=mo*vec3(1.,.97,.93)*.26*exp(-ml*7.);k=mix(k,vec3(1.,.985,.95)*cr,mo*disc*.94*step(.8,q));
float y=u.y;vec2 z=vec2(p.x*1.15,y*2.6/(1.+.4*y));float w=fb(z*1.25+vec2(t*.6,0.));float f=fb(z*1.7+w*1.3+vec2(t,-t*.12));float cov=mix(.78,.28,cv);float cl=smoothstep(cov,cov+.36,f+.13*(1.-y));float li=fb(z*1.7+w*1.3+vec2(t,-t*.12)+vec2(.10,.16));vec3 cc=mix(d,mix(b,d,.35),smoothstep(-.06,.26,li-f+.05));k=mix(k,cc,cl*.88);
if(ra>.01){vec2 e=vec2(p.x*46.+p.y*7.,p.y*2.3+t*46.);vec2 ei=floor(e);float e1=h(ei);e.y+=e1*3.;ei=floor(e);vec2 ef=fract(e);k+=ra*.24*step(.72,h(ei))*smoothstep(.06,0.,abs(ef.x-.5))*smoothstep(0.,.6,ef.y)*smoothstep(1.,.7,ef.y);}
float fg=fb(vec2(p.x*1.1+t*1.4,y*3.));k=mix(k,mix(c,vec3(1.),.35),fo*smoothstep(.85,.05,y)*(.35+.6*fg));
k+=(h(gl_FragCoord.xy+fract(t))-.5)*.014;gl_FragColor=vec4(k,1.);}`;
export function sky(canvas, still) {
  const g = canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power' }); if (!g) { canvas.remove(); return { to() {} }; }
  const make = (k, s) => { const o = g.createShader(k); g.shaderSource(o, s); g.compileShader(o); return o; }, P = g.createProgram(); g.attachShader(P, make(g.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}')); g.attachShader(P, make(g.FRAGMENT_SHADER, F)); g.linkProgram(P); if (!g.getProgramParameter(P, g.LINK_STATUS)) { console.error(g.getProgramInfoLog(P)); canvas.remove(); return { to() {} }; } g.useProgram(P);
  g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW); const l = g.getAttribLocation(P, 'p'); g.enableVertexAttribArray(l); g.vertexAttribPointer(l, 2, g.FLOAT, false, 0, 0); const U = k => g.getUniformLocation(P, k), u = Object.fromEntries('r t cv st mo ra fo a b c d'.split(' ').map(k => [k, U(k)]));
  let v = read('').v, goal = v, time = 20, on = true, going = false, last = 0;
  const draw = () => { g.uniform1f(u.t, time); ['a', 'b', 'c', 'd'].forEach((k, i) => g.uniform3fv(u[k], v.slice(i * 3, i * 3 + 3))); ['cv', 'st', 'mo', 'ra', 'fo'].forEach((k, i) => g.uniform1f(u[k], v[12 + i])); g.drawArrays(g.TRIANGLES, 0, 3); };
  const size = () => { const w = canvas.clientWidth, h = canvas.clientHeight, k = Math.min(1, 1100 / Math.max(w, h)); canvas.width = Math.max(2, w * k); canvas.height = Math.max(2, h * k); g.viewport(0, 0, canvas.width, canvas.height); g.uniform2f(u.r, canvas.width, canvas.height); draw(); };
  const step = t => { if (!on || document.hidden) { going = false; last = 0; return; } const dt = last ? Math.min(60, t - last) / 1000 : 0; last = t; const e = 1 - Math.exp(-dt * 1.9); v = v.map((x, i) => x + (goal[i] - x) * e); time += dt * (.02 + v[17] * .07); draw(); requestAnimationFrame(step); };
  const wake = () => { if (!still && on && !going) { going = true; requestAnimationFrame(step); } }; new ResizeObserver(size).observe(canvas); new IntersectionObserver(([e]) => { on = e.isIntersecting; wake(); }).observe(canvas); document.addEventListener('visibilitychange', wake);
  return { to(n) { goal = n; if (still) { v = n; draw(); } } };
}
