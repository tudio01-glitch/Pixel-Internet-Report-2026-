/**
 * The pixel field — one fullscreen shader pass (brief §4, preferred path).
 *
 * Layers are uploaded as textures and drawn with ONE program and ONE uniform
 * set. Only `grid`, `waveFront`, `direction` and `displacement` change per
 * frame; everything else is uploaded when the config changes. Each layer adds a
 * draw call and a front offset — which is how the type can start dissolving
 * later than the swoosh while still riding the same front, and how the icons
 * pixelate as their own layer above the hero without a second effect.
 *
 * WebGL1 syntax on purpose: it compiles unchanged on a webgl2 context, so the
 * shader path covers everything that has GPU at all and the ladder is left for
 * machines that genuinely have none.
 */

import { WAVEFRONT_GLSL, DISPLACE_GLSL } from './wavefront.js';

const VERT = /* glsl */`
attribute vec2 a_pos;      // unit quad, 0..1
uniform vec4 u_rect;       // the layer's bounds in stage uv: x0,y0,x1,y1
varying vec2 v_uv;
void main() {
  // uv.y = 0 is the TOP of the layer buffer, which is where the front starts.
  // Drawing only the layer's own bounds keeps the uv identical to a fullscreen
  // pass — the fragment shader cannot tell the difference — while cutting the
  // fill rate of a four-layer frame to the area the art actually covers.
  v_uv = mix(u_rect.xy, u_rect.zw, a_pos);
  gl_Position = vec4(v_uv.x * 2.0 - 1.0, 1.0 - v_uv.y * 2.0, 0.0, 1.0);
}`;

const FRAG = /* glsl */`
precision highp float;
varying vec2 v_uv;

uniform sampler2D u_tex;
uniform vec2  u_grid;        // cells across, cells down
uniform float u_front;       // the wavefront, 0..1+band
uniform vec2  u_dir;         // travel direction for this beat
uniform float u_disp;        // displacementStrength
uniform float u_band;
uniform float u_gutter;      // gutter as a share of the cell
uniform float u_alpha;
uniform float u_aspect;
uniform vec2  u_texel;       // 1 / resolution, to take displacement into uv
uniform float u_scatter;
uniform float u_gravity;
uniform float u_stagger;
uniform float u_spring;
uniform float u_friction;
uniform float u_swell;
uniform float u_lift;
uniform vec2  u_pointer;     // cursor in stage uv; off-stage when idle
uniform float u_reach;       // radius of influence, in uv-y units
uniform float u_force;       // push at the centre, in px

${WAVEFRONT_GLSL}
${DISPLACE_GLSL}

void main() {
  vec2 uv = v_uv;

  float diag = diagonalAt(uv, u_aspect);
  float ramp = cellRamp(diag, u_front, u_band);

  // crisp ahead of the front — nothing to compute, and it is the common case
  if (ramp <= 0.0) {
    gl_FragColor = texture2D(u_tex, uv) * u_alpha;
    return;
  }

  vec2 cell = floor(uv * u_grid);
  vec2 centre = (cell + 0.5) / u_grid;

  vec2 d = displaceCell(cell, ramp, u_dir, u_scatter, u_gravity,
                        u_stagger, u_spring, u_friction) * u_disp;
  // the cursor pushes whatever the front has already taken apart
  d += repelFromPointer(centre, u_pointer, u_reach, u_force, u_aspect, ramp);
  vec2 src = centre - d * u_texel;

  // a cell displaced off the buffer carries nothing back with it
  float inside = step(0.0, src.x) * step(src.x, 1.0)
               * step(0.0, src.y) * step(src.y, 1.0);

  // pixelSize = mix(1, maxPixelSize, ease(front − cellPosition)): at ramp 0 the
  // texel itself, at ramp 1 the whole cell, sampled at its centre
  vec4 mosaic = texture2D(u_tex, clamp(src, 0.0, 1.0)) * inside;
  vec4 crisp  = texture2D(u_tex, uv);
  vec4 col = mix(crisp, mosaic, ramp);

  // the tile is always smaller than the cell — the gutter is the signature.
  // swell lets a displaced tile grow, so disturbance reads as depth.
  float travel = clamp(length(d) * u_texel.x * u_grid.x, 0.0, 1.0);
  float g = max(0.0, u_gutter * (1.0 - travel * u_swell)) * 0.5;
  vec2 f = fract(uv * u_grid);
  float tile = step(g, f.x) * step(f.x, 1.0 - g)
             * step(g, f.y) * step(f.y, 1.0 - g);
  col *= mix(1.0, tile, ramp);

  // lift: a displaced cell lightens toward its OWN highlight, never a new hue
  col.rgb += (col.a - col.rgb) * (travel * u_lift);

  gl_FragColor = col * u_alpha;
}`;

function compile(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh);
    gl.deleteShader(sh);
    throw new Error(`[pixel-gl] shader failed: ${log}`);
  }
  return sh;
}

/**
 * @param {HTMLCanvasElement} canvas
 * @returns {null | object} null when there is no usable GL context — the caller
 *          falls through to the ladder
 */
export function createGLRenderer(canvas) {
  const attrs = { alpha: true, antialias: false, depth: false, stencil: false,
    premultipliedAlpha: true, powerPreference: 'high-performance' };
  const gl = canvas.getContext('webgl2', attrs) || canvas.getContext('webgl', attrs);
  if (!gl) return null;

  let program;
  try {
    program = gl.createProgram();
    gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERT));
    gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAG));
    gl.bindAttribLocation(program, 0, 'a_pos');
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(`[pixel-gl] link failed: ${gl.getProgramInfoLog(program)}`);
    }
  } catch (err) {
    console.warn(err);
    return null;
  }

  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const u = {};
  for (const name of ['u_tex', 'u_grid', 'u_front', 'u_dir', 'u_disp', 'u_band',
    'u_gutter', 'u_alpha', 'u_aspect', 'u_texel', 'u_scatter', 'u_gravity',
    'u_stagger', 'u_spring', 'u_friction', 'u_swell', 'u_lift', 'u_rect',
    'u_pointer', 'u_reach', 'u_force']) {
    u[name] = gl.getUniformLocation(program, name);
  }

  gl.useProgram(program);
  gl.uniform1i(u.u_tex, 0);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);   // premultiplied
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);

  const textures = new Map();
  let width = 1;
  let height = 1;
  let disposed = false;

  function textureFor(layer) {
    let entry = textures.get(layer.name);
    if (!entry) {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      entry = { tex, version: -1 };
      textures.set(layer.name, entry);
    }
    return entry;
  }

  return {
    kind: 'webgl',

    resize(cssW, cssH, dpr) {
      width = Math.max(1, Math.round(cssW * dpr));
      height = Math.max(1, Math.round(cssH * dpr));
      canvas.width = width;
      canvas.height = height;
      canvas.style.width = `${cssW}px`;
      canvas.style.height = `${cssH}px`;
      gl.viewport(0, 0, width, height);
    },

    /** Push a layer's pixels to the GPU. Called only when the layer repaints. */
    upload(layer, version) {
      if (disposed) return;
      const entry = textureFor(layer);
      if (entry.version === version) return;
      entry.version = version;
      gl.bindTexture(gl.TEXTURE_2D, entry.tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, layer.canvas);
    },

    /** Uniforms that only move when the config does. */
    setConfig(cfg, cssW, cssH) {
      if (disposed) return;
      gl.useProgram(program);
      const cellsX = Math.max(1, cssW / cfg.maxPixelSize);
      const cellsY = Math.max(1, cssH / cfg.maxPixelSize);
      gl.uniform2f(u.u_grid, cellsX, cellsY);
      gl.uniform1f(u.u_band, cfg.waveBandWidth);
      gl.uniform1f(u.u_gutter, Math.min(0.9, cfg.gutter / cfg.maxPixelSize));
      gl.uniform1f(u.u_aspect, cssW / Math.max(1, cssH));
      gl.uniform2f(u.u_texel, 1 / Math.max(1, cssW), 1 / Math.max(1, cssH));
      gl.uniform1f(u.u_scatter, cfg.scatter);
      gl.uniform1f(u.u_gravity, cfg.gravity);
      gl.uniform1f(u.u_stagger, cfg.stagger);
      gl.uniform1f(u.u_spring, cfg.spring);
      gl.uniform1f(u.u_friction, cfg.friction);
      gl.uniform1f(u.u_swell, cfg.swell);
      gl.uniform1f(u.u_lift, cfg.lift);
      // reach is authored in px and consumed in uv-y, so it tracks the stage
      gl.uniform1f(u.u_reach, cfg.reach / Math.max(1, cssH));
      gl.uniform1f(u.u_force, cfg.force);
    },

    /** Where the cursor is, in stage uv. Off-stage parks the field. */
    setPointer(x, y) {
      if (disposed) return;
      gl.useProgram(program);
      gl.uniform2f(u.u_pointer, x, y);
    },

    beginFrame() {
      if (disposed) return;
      gl.useProgram(program);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    },

    /**
     * One layer, one draw. The four per-frame uniforms travel with it.
     * @param {object} layer
     * @param {{front:number, direction:{x:number,y:number}, displacement:number, alpha:number}} at
     */
    drawLayer(layer, at) {
      if (disposed) return;
      const entry = textures.get(layer.name);
      if (!entry || at.alpha <= 0.01) return;

      const b = layer.bounds;
      const w = Math.max(1, layer.width);
      const h = Math.max(1, layer.height);
      if (b.w <= 0 || b.h <= 0) return;

      gl.uniform4f(u.u_rect, b.x / w, b.y / h, (b.x + b.w) / w, (b.y + b.h) / h);
      gl.uniform1f(u.u_front, at.front);
      gl.uniform2f(u.u_dir, at.direction.x, at.direction.y);
      gl.uniform1f(u.u_disp, at.displacement);
      gl.uniform1f(u.u_alpha, at.alpha);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, entry.tex);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },

    destroy() {
      disposed = true;
      textures.forEach(({ tex }) => gl.deleteTexture(tex));
      textures.clear();
      gl.deleteBuffer(quad);
      gl.deleteProgram(program);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
