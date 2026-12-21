"use strict";
// A static ray-traced view loads immediately. Only allocate the GPU surface on rotation.
const viewer = (() => {
  const frame = document.querySelector(".structure"),
    canvas = document.getElementById("rotate");
  const reset = document.getElementById("reset"),
    still = document.getElementById("model");
  let index = 0,
    x = 0,
    y = 0,
    task = 0,
    drag,
    renderer,
    unavailable = false;
  const source = `#version 300 es
 precision highp float;
 uniform vec4 uA[80],uB[80];
 uniform vec2 center,scale;
 `;
  function makeRenderer(gl) {
    // Each sphere or cylinder gets one bounding quad and its analytic front surface.
    const vertex =
      source +
      `
   out highp vec2 xy;
   flat out highp int idx;
   void main(){
    idx=gl_InstanceID;
    vec2 corner=vec2(gl_VertexID%2,gl_VertexID/2);
    vec4 a=uA[idx],b=uB[idx];
    xy=mix(min(a.xy,b.xy)-a.w,max(a.xy,b.xy)+a.w,corner);
    gl_Position=vec4((xy-center)*scale,0,1);
   }`;
    const fragment =
      source +
      `
   uniform int count;
   in highp vec2 xy;
   flat in highp int idx;
   out vec4 result;
   const vec3 pigment[5]=vec3[5](vec3(.39,.44,.54),vec3(.875,.888,.93),vec3(.009,.019,.054),vec3(.016,.065,.90),vec3(.96,.041,.012));
   float sat(float f){return clamp(f,0.,1.);}
   float spot(vec3 r,vec3 l,float p){return pow(sat(dot(r,normalize(l))),p);}
   void main(){
    vec4 a=uA[idx], b=uB[idx];
    vec3 eye=vec3(xy,20),D=vec3(0,0,-1);
    vec3 v=b.xyz-a.xyz,U=eye-a.xyz;
    float len=length(v);
    vec3 T=v/max(.00001,len);
    vec3 ray=D-T*dot(T,D), q=U-T*dot(U,T);
    float A=dot(ray,ray),B=dot(q,ray),C=dot(q,q)-a.w*a.w;
    float delta=B*B-A*C;
    if(delta<=0.||A<1.e-7) discard;
    float t=(-B-sqrt(delta))/A;
    vec3 P=eye+D*t;
    float k=dot(T,P-a.xyz);
    if(len>0. && (k<0.||k>len)) discard;
    gl_FragDepth=t/40.;
    vec3 N=normalize(P-a.xyz-k*T), R=reflect(D,N);
    vec3 sun=normalize(vec3(-.55,.75,.74)),rim=normalize(vec3(.84,.55,-.3)),blue=vec3(.55,.7,1.);
    float sha=0.,contact=0.,dir=0.;
    for(int j=0;j<80;j++){
      if(j>=count) break;
      if(j==idx) continue;
      vec3 s=uA[j].xyz-P,axis=uB[j].xyz-uA[j].xyz;
      s+=axis*sat(-dot(axis,s)/max(1.e-8,dot(axis,axis)));
      float dist=max(length(s),.0001),r=uA[j].w;
      s/=dist;
      float w=sat(r*r/(dist*dist));
      sha+=w*sat(dot(N,s)+.18)*(uB[j].w==0.?.56:1.);
      contact+=exp(-max(0.,dist-r)*12.);
      dir+=w*sat(dot(s,sun)*2.7-1.67);
    }
    float ao=exp(-sha*.94-.54*contact);
    float light=sat(dot(N,sun)*.77+.27)*exp(-dir*.98);
    float f=pow(1.-sat(N.z),3.4);
    vec3 c=pigment[int(b.w)]*((.19+.105*N.y+1.02*light)+blue*(.54*sat(dot(N,rim))+.09-.1*N.y));
    c+=.012+.04*N.y*N.y;
    float stripe=spot(R,vec3(-.58,.84,.24),15.)*.48+spot(R,vec3(-.58,.84,.24),70.)*.48;
    float bar=exp(-pow(abs((R.y+.22*R.x-.58)*9.5),2.))*sat((R.z+.5)*.8)*.16;
    float other=spot(R,vec3(.84,.35,-.52),24.)*.68+spot(R,vec3(-.97,.02,-.43),36.)*.45;
    vec3 spec=(stripe+bar)*exp(-dir*1.9)+blue*(other+spot(R,vec3(.18,-.76,-.52),8.)*.16);
    c=(c+spec*(b.w==0.?1.22:1.))*ao+vec3(.63,.74,1.)*((.027+.49*f)*(.13+.87*ao));
    result=vec4(pow(clamp(c,0.,1.),vec3(.475)),1.);
   }`;
    const program = gl.createProgram();
    for (const [type, src] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, src);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
        throw new Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
      throw new Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    gl.enable(gl.DEPTH_TEST);
    const u = Object.fromEntries(
      ["uA", "uB", "count", "center", "scale"].map((n) => [n, gl.getUniformLocation(program, n)]),
    );
    return function render(shapes) {
      const ratio = Math.min(2, Math.max(1.5, devicePixelRatio));
      const w = Math.round(frame.clientWidth * ratio),
        h = Math.round(frame.clientHeight * ratio);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
      const a = [],
        b = [];
      let left = 100,
        bot = 100,
        right = -100,
        top = -100;
      function turn(i, j, k) {
        const u = i * Math.cos(y) + k * Math.sin(y),
          v = k * Math.cos(y) - i * Math.sin(y);
        return [u, j * Math.cos(x) - v * Math.sin(x), v * Math.cos(x) + j * Math.sin(x)];
      }
      for (const [type, r, i, j, k, l, m, n] of shapes) {
        const [px, py, pz] = turn(i, j, k);
        a.push(px, py, pz, r);
        b.push(...turn(l, m, n), type);
        left = Math.min(left, px - r);
        bot = Math.min(bot, py - r);
        right = Math.max(right, px + r);
        top = Math.max(top, py + r);
      }
      gl.uniform4fv(u.uA, a);
      gl.uniform4fv(u.uB, b);
      gl.uniform1i(u.count, shapes.length);
      const scale = Math.min(w / (right - left), h / (top - bot));
      gl.uniform2f(u.center, (right + left) / 2, (top + bot) / 2);
      gl.uniform2f(u.scale, (2 * scale) / w, (2 * scale) / h);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, shapes.length);
    };
  }
  function paint() {
    task = 0;
    if (unavailable || (!x && !y) || !document.getElementById("skeletal").hidden) return;
    try {
      if (!renderer) {
        const gl = canvas.getContext("webgl2", {
          alpha: true,
          antialias: true,
          preserveDrawingBuffer: true,
        });
        if (!gl) {
          unavailable = true;
          select(index);
          return;
        }
        renderer = makeRenderer(gl);
      }
      renderer(geometries[index]);
      still.hidden = true;
      canvas.hidden = false;
      reset.hidden = false;
    } catch (err) {
      unavailable = true;
      console.warn("Using the static molecular model.", err);
      select(index);
    }
  }
  function select(i) {
    index = i;
    x = y = 0;
    drag = null;
    canvas.hidden = true;
    reset.hidden = true;
    const modelOn = document.getElementById("skeletal").hidden,
      active = modelOn && !unavailable;
    still.hidden = !modelOn;
    frame.classList.toggle("active", active);
    if (active) {
      frame.tabIndex = 0;
      frame.title = "Drag to rotate. Use arrow keys to turn the molecule and Home to reset.";
      frame.setAttribute("role", "group");
      frame.setAttribute("aria-label", compounds[i].name + ". " + frame.title);
    } else
      for (const attr of ["tabindex", "title", "role", "aria-label"]) frame.removeAttribute(attr);
  }
  function update() {
    if (!x && !y) select(index);
    else if (!task) task = requestAnimationFrame(paint);
  }
  frame.addEventListener("pointerdown", (e) => {
    if (e.button || !frame.classList.contains("active")) return;
    drag = { id: e.pointerId, x, y, m: e.clientX, n: e.clientY };
    frame.setPointerCapture(e.pointerId);
  });
  frame.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    x = drag.x + (e.clientY - drag.n) * 0.013;
    y = drag.y + (e.clientX - drag.m) * 0.013;
    update();
  });
  frame.onlostpointercapture = () => {
    drag = null;
  };
  frame.onkeydown = (e) => {
    const d = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[
      e.key
    ];
    if (e.key === "Home") {
      e.preventDefault();
      select(index);
    }
    if (d) {
      e.preventDefault();
      x += d[0] * 0.25;
      y += d[1] * 0.25;
      update();
    }
  };
  reset.onclick = () => {
    select(index);
    frame.focus({ preventScroll: true });
  };
  canvas.addEventListener("webglcontextlost", () => {
    unavailable = true;
    select(index);
  });
  new ResizeObserver(() => {
    if (!canvas.hidden) update();
  }).observe(frame);
  return { select };
})();
