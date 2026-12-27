// A rendered picture whose lights can be changed while you watch.
// The render keeps the light of every ring apart (img/<name>-light.webp, one grey cell each), so the page only has to
// add them up again: studio + sum(light x colour). Without WebGL the still picture stays.
(function (root) {
  const P = (root.PAEIS = root.PAEIS || {});
  const N = 10;
  const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  // The health scale of the brand: cold light is healthy, raspberry is trouble. Two versions, for dark and for white.
  const DARK = [[0, "#ff1f55"], [45, "#ff2f62"], [62, "#ff86a4"], [78, "#ffc9d8"], [88, "#c6e2ff"], [100, "#86c8ff"]];
  const LIGHT = [[0, "#c2124f"], [45, "#c2124f"], [62, "#cf4a78"], [78, "#b5708f"], [88, "#4d86ad"], [100, "#1f78b4"]];
  function scale(score, light) {
    const S = light ? LIGHT : DARK;
    let i = 1;
    while (i < S.length - 1 && score > S[i][0]) i++;
    const [a, ca] = S[i - 1], [b, cb] = S[i];
    const t = Math.max(0, Math.min(1, (score - a) / (b - a))), x = hex(ca), y = hex(cb);
    return x.map((v, k) => v + (y[k] - v) * t);
  }
  P.scale = scale;
  P.css = (score, light) => `rgb(${scale(score, light).map((v) => Math.round(v * 255)).join(" ")})`;

  const VS = "attribute vec2 p;varying vec2 v;void main(){v=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}";
  const FS = `precision highp float;varying vec2 v;
uniform sampler2D base,light,glow;uniform vec3 col[${N}];uniform vec2 lit[${N}];uniform vec2 ctr[${N}];
uniform vec3 pos,tl,tr,bl;uniform vec2 grid,px;uniform vec3 torch;uniform float studio,seed;
vec3 srgb(vec3 x){return mix(1.055*pow(max(x,0.),vec3(1./2.4))-.055,x*12.92,step(x,vec3(.0031308)));}
float own(vec2 q){return floor(texture2D(glow,(floor(q*px)+.5)/px).g*255./20.+.5);}
void main(){
  vec3 b=texture2D(base,v).rgb;vec3 x=1.4*pow(b,vec3(2.4))*vec3(.75,.82,1.)*.42*studio;
  vec2 d=(v-torch.xy)*vec2(px.x/px.y,1.);x*=1.+torch.z*exp(-dot(d,d)*9.);
  float o=own(v);float e=texture2D(glow,v).r*7.;
  vec3 ray=tl+(tr-tl)*v.x+(bl-tl)*v.y;vec2 g=pos.xy+ray.xy*((.035-pos.z)/ray.z);
  vec2 cell=1./grid;
  for(int i=0;i<${N};i++){
    float fi=float(i);if(fi>=grid.x*grid.y)break;
    vec2 q=(vec2(mod(fi,grid.x),floor(fi/grid.x))+clamp(v,.002,.998))*cell;
    float l=texture2D(light,q).r;l=1.2*l*l*l;
    x+=l*col[i]*lit[i].x*1.5;
    if(abs(o-fi)<.5&&e>.02){
      vec2 r=g-ctr[i];float a=e;
      if(abs(length(r)-1.13)<.05){float t=fract(atan(-r.x,-r.y)/6.2831853);a*=mix(.05,1.,1.-smoothstep(lit[i].y-.004,lit[i].y+.004,t));}
      x+=a*col[i]*lit[i].x*1.5;
    }
  }
  x=mat3(.90,.05,.04,.06,.90,.06,.04,.05,.90)*x;x=srgb(1.-exp(-x));
  x+=(fract(sin(dot(gl_FragCoord.xy+seed,vec2(12.9898,78.233)))*43758.5453)-.5)/255.*1.5;
  gl_FragColor=vec4(x,1.);}`;

  const load = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });

  class Relight {
    // el holds <img src="img/<name>-still.webp">; the canvas is laid over it once everything is there.
    constructor(el) {
      this.el = el;
      this.name = el.dataset.relight;
      this.lights = {};
      this.torch = [0.5, 0.4, 0];
      this.aim = [0.5, 0.4, 0];
      this.studio = 1;
      this.dirty = true;
    }
    async start() {
      const dir = this.el.dataset.dir || "img/";
      const info = JSON.parse(this.el.querySelector("script[type='application/json']").textContent);
      this.info = info;
      for (const n of info.order) this.lights[n] = { score: 100, level: 1 };
      const canvas = document.createElement("canvas");
      canvas.setAttribute("aria-hidden", "true");
      const gl = canvas.getContext("webgl", { antialias: false, alpha: false, powerPreference: "low-power" });
      if (!gl || gl.getParameter(gl.MAX_TEXTURE_SIZE) < 4096) return false;
      const [base, light, glow] = await Promise.all(["base", "light", "glow"].map((k) => load(P.files?.[`${this.name}-${k}`] || `${dir}${this.name}-${k}.webp`)));
      const prog = gl.createProgram();
      for (const [t, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) {
        const sh = gl.createShader(t);
        gl.shaderSource(sh, s); gl.compileShader(sh);
        if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) return false;
        gl.attachShader(prog, sh);
      }
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.bindAttribLocation(prog, 0, "p"); gl.vertexAttribPointer(gl.getAttribLocation(prog, "p"), 2, gl.FLOAT, false, 0, 0);
      const u = (n) => gl.getUniformLocation(prog, n);
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      [["base", base], ["light", light], ["glow", glow]].forEach(([n, img], i) => {
        gl.activeTexture(gl.TEXTURE0 + i);
        gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
        for (const [k, w] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, w);
        gl.uniform1i(u(n), i);
      });
      const c = info.cam;
      gl.uniform3fv(u("pos"), c.pos); gl.uniform3fv(u("tl"), c.tl); gl.uniform3fv(u("tr"), c.tr); gl.uniform3fv(u("bl"), c.bl);
      gl.uniform2f(u("grid"), info.cols, info.rows); gl.uniform2f(u("px"), info.w, info.h);
      const ctr = new Float32Array(2 * N);
      info.order.forEach((n, i) => ctr.set(info.things[n].xy, 2 * i));
      gl.uniform2fv(u("ctr"), ctr);
      this.gl = gl; this.canvas = canvas;
      this.u = { col: u("col"), lit: u("lit"), torch: u("torch"), studio: u("studio"), seed: u("seed") };
      this.size(); this.draw();
      this.el.append(canvas);
      this.el.classList.add("live");
      this.onresize = new ResizeObserver(() => { this.size(); this.draw(); });
      this.onresize.observe(this.el);
      return true;
    }
    size() {
      const w = Math.min(this.info.w, Math.round(this.el.clientWidth * Math.min(root.devicePixelRatio || 1, 2)));
      this.canvas.width = Math.max(2, w); this.canvas.height = Math.max(2, Math.round((w * this.info.h) / this.info.w));
      this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    }
    // score sets colour and how much of the ring is lit; level is brightness, 0 to 1 and a little more.
    set(name, score, level = 1) {
      const l = this.lights[name];
      if (!l || (Math.abs(l.score - score) < 0.05 && Math.abs(l.level - level) < 0.004)) return;
      l.score = score; l.level = level; this.dirty = true;
    }
    follow(target) {
      target.addEventListener("pointermove", (e) => {
        if (e.pointerType === "touch") return;
        const r = this.el.getBoundingClientRect();
        this.aim = [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, 0.9];
      });
      target.addEventListener("pointerleave", () => (this.aim[2] = 0));
    }
    tick() {
      for (let i = 0; i < 3; i++) {
        const d = this.aim[i] - this.torch[i];
        if (Math.abs(d) > 0.002) { this.torch[i] += d * 0.09; this.dirty = true; }
      }
      if (this.dirty) this.draw();
    }
    draw() {
      const gl = this.gl, col = new Float32Array(3 * N), lit = new Float32Array(2 * N);
      this.info.order.forEach((n, i) => {
        const l = this.lights[n];
        col.set(scale(l.score).map(lin), 3 * i);
        lit.set([l.level, l.score >= 99.5 ? 1.1 : l.score / 100], 2 * i);
      });
      gl.uniform3fv(this.u.col, col); gl.uniform2fv(this.u.lit, lit);
      gl.uniform3fv(this.u.torch, this.torch); gl.uniform1f(this.u.studio, this.studio); gl.uniform1f(this.u.seed, Math.random() * 50);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      this.dirty = false;
    }
  }
  P.Relight = Relight;
})(globalThis);
