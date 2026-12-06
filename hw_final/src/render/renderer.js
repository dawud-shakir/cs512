import {
  frustum, identity, lookAt, multiply, multiplyInto, ortho, perspective, rotateX, rotateY, rotateZ,
  scale, transformDirection, transformPoint, translate,
} from "../math/mat4.js";
import {
  createCube, createCylinder, createFlipper, createSphere, createTorus,
} from "../geometry/meshes.js";
import { createTextMesh } from "../geometry/text.js";
import { currentLevelConfig, game } from "../game/physics.js";
import {
  ARROW_LIT, BALL_RADIUS, GATE_HALF, LAUNCH_FLASH, LANE_X, fieldIndexForY, table,
} from "../game/table.js";
import { createEscherPass } from "./passes/escher.js";

const SHADER_FILES = {
  VERTEX_SHADER: "scene.vert.glsl",
  FRAGMENT_SHADER: "scene.frag.glsl",
  ESCHER_VERTEX_SHADER: "escher.vert.glsl",
  ESCHER_FRAGMENT_SHADER: "escher.frag.glsl",
  SHADOW_VERTEX_SHADER: "shadow.vert.glsl",
  SHADOW_FRAGMENT_SHADER: "shadow.frag.glsl",
  TRAIL_VERTEX_SHADER: "trail.vert.glsl",
  TRAIL_FRAGMENT_SHADER: "trail.frag.glsl",
  SKY_VERTEX_SHADER: "sky.vert.glsl",
  SKY_FRAGMENT_SHADER2: "sky.frag.glsl",
  POST_VERTEX_SHADER: "fullscreen.vert.glsl",
  SKY_FRAGMENT_SHADER: "sky-texture.frag.glsl",
  BLUR_FRAGMENT_SHADER: "blur.frag.glsl",
  COMPOSITE_FRAGMENT_SHADER: "composite.frag.glsl",
};

const shaderSources = Object.fromEntries(await Promise.all(
  Object.entries(SHADER_FILES).map(async ([name, path]) => {
    const url = new URL(`./shaders/${path}`, import.meta.url);
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Failed to load shader ${url}: ${response.status}`);
    return [name, await response.text()];
  }),
));

const VERTEX_SHADER = shaderSources.VERTEX_SHADER;

const FRAGMENT_SHADER = shaderSources.FRAGMENT_SHADER;


//now runs on gpu becasue the js version was too slow - 
//######################################################################
// ============================================================
// 1. SHADERS
// ============================================================

//Fullscreen triangle, generated without a vertex buffer.
//Extends triangle past screenspace to cover whole viewport
// ============================================================
// 2. WEBGL RESOURCE SETUP
// ============================================================

const SHADOW_VERTEX_SHADER = shaderSources.SHADOW_VERTEX_SHADER;

const SHADOW_FRAGMENT_SHADER = shaderSources.SHADOW_FRAGMENT_SHADER;

const TRAIL_VERTEX_SHADER = shaderSources.TRAIL_VERTEX_SHADER;

const TRAIL_FRAGMENT_SHADER = shaderSources.TRAIL_FRAGMENT_SHADER;

const SKY_VERTEX_SHADER = shaderSources.SKY_VERTEX_SHADER;

const SKY_FRAGMENT_SHADER2 = shaderSources.SKY_FRAGMENT_SHADER2;

const POST_VERTEX_SHADER = shaderSources.POST_VERTEX_SHADER;

const SKY_FRAGMENT_SHADER = shaderSources.SKY_FRAGMENT_SHADER;

const BLUR_FRAGMENT_SHADER = shaderSources.BLUR_FRAGMENT_SHADER;

const COMPOSITE_FRAGMENT_SHADER = shaderSources.COMPOSITE_FRAGMENT_SHADER;

const NO_MAPPING = 0, EMISSION_MAPPING = 1, FLOOR_MAPPING = 2;
export const CIRCUIT_FLOOR = 0;
export const CONFORMAL_FLOOR = 1;
export const SKY_GRID = 0;
export const SKY_2D = 1;
export const SKY_3D = 2;

const LIGHTS = [
  { pos: [-22, 8, 22], color: [0.55, 0.65, 0.85] },
  { pos: [10, -8, 14], color: [0.12, 0.16, 0.28] },
];

const PALETTES = [
  {
    fog: [0.03, 0.12, 0.32], sky: [0.0, 0.02, 0.08], rail: [0.8, 2.6, 5.0], flipper: [2.2, 4.4, 5.0], bumper: [0.6, 1.8, 5.0],
    insert: [0.5, 1.6, 3.6], grid: [0.1, 0.4, 0.9], trail: [2.0, 4.5, 7.0], block: [0.05, 0.2, 0.48]
  },
  {
    fog: [0.13, 0.02, 0.12], sky: [0.03, 0.0, 0.03], rail: [1.0, 3.6, 4.2], flipper: [1.6, 4.4, 4.8], bumper: [5.0, 0.8, 3.2],
    insert: [3.0, 0.4, 1.8], grid: [0.9, 0.12, 0.6], trail: [7.0, 2.6, 5.4], block: [0.48, 0.07, 0.38]
  },
  {
    fog: [0.16, 0.06, 0.01], sky: [0.04, 0.01, 0.0], rail: [5.0, 2.0, 0.4], flipper: [5.0, 4.0, 1.0], bumper: [5.0, 1.4, 0.3],
    insert: [3.0, 1.2, 0.2], grid: [0.9, 0.35, 0.06], trail: [7.0, 4.6, 1.6], block: [0.48, 0.19, 0.04]
  },
];

const IS_MOBILE = matchMedia("(pointer: coarse)").matches;
const SHADOW_MAP_SIZE = IS_MOBILE ? 1024 : 2048;
const MAX_DPR = IS_MOBILE ? 1.5 : 2;
const ENVIRONMENT_SIZE = 128;
const STAR_SCALE = 150, ENVIRONMENT_STAR_SCALE = 16;

// Five faced cubemap for ball to sample from for its reflection
const CUBE_FACES = [
  { dir: [1, 0, 0], up: [0, -1, 0] },
  { dir: [-1, 0, 0], up: [0, -1, 0] },
  { dir: [0, 1, 0], up: [0, 0, 1] },
  { dir: [0, -1, 0], up: [0, 0, -1] },
  { dir: [0, 0, 1], up: [0, -1, 0] },
];
// How many repeat levels while blurring
const BLOOM_LEVELS = 4;
// At least this brightness for bloom (HDR)
const BLOOM_THRESHOLD = 1.0;
// How many positions/times to store
const TRAIL_LENGTH = 40;
// Train's width
const TRAIL_WIDTH = 0.4;

const CABINET = {
  rim: 1.2,
  front: -2.5,
  wallTop: 1.2,
  floor: -0.6,
  base: -1.4,
};
const WALL_HEIGHT = 1.0, WALL_THICK = 0.32;
const FLIPPER_HEIGHT = 0.65;
const COIL_RINGS = 19, COIL_START = 1.9, COIL_SPACING = 0.55, COIL_RADIUS = 0.62;
const ATTRACT_LIGHT_SCALE = 0.18;
const ATTRACT_AMBIENT_SCALE = 0.32;
const ATTRACT_DIM_EMISSIVE = 0.16;
const ATTRACT_FLOOR_DIM = 0.2;
const ATTRACT_FLASH_DURATION = 0.48;
const ATTRACT_FLASH_INTERVAL = 1 / 2.2;
const ATTRACT_COIL_SPEED = 18.0;
const ATTRACT_COIL_DECAY = 0.085;
const EDM_BPM = 106;
const MAX_ARROWS = 32;
const MAX_FLOOR_SPOTS = 8;
const CENTER_EMBLEM = [9.2, 12.0];
const BOTTOM_DOTS = [[7.4, 1.6], [9.2, 1.6], [11.0, 1.6]];
const FIELD_FLOORS = ["textures/neon/playfield.png", "textures/neon/field2.png", "textures/neon/field3.png"];
const FIELD_NORMAL_MAPS = ["textures/neon/playfield_normal.png", "textures/neon/field2_normal.png",
  "textures/neon/field3_normal.png"];
const FLAT_NORMAL = [128, 128, 255, 255];
const NO_CLIP = [0, 0, 0, 1];

const GROUND = { x0: -100, y0: -90, x1: 120, y1: 150, z: -12, cell: 4 };
const BLOCKS = [
  [-15, -4, -7, 6, 2.5], [-11, 9, -4, 17, 5], [-18, 14, -12, 26, 8], [-9, 22, -4, 30, 3.5], [-16, 31, -6, 40, 6],
  [24, -2, 31, 7, 4], [25, 10, 33, 20, 7], [30, 22, 38, 30, 3], [25, 28, 31, 38, 5],
  [-8, 50, -2, 58, 4], [21, 57, 28, 64, 7], [21, 43, 30, 54, 3], [-20, 46, -10, 58, 9], [34, 40, 44, 50, 10],
  [-14, 64, -6, 74, 6], [24, 68, 33, 78, 4], [-20, 78, -10, 90, 9], [22, 84, 32, 92, 6],
  [2, 88, 10, 96, 5], [12, 86, 20, 94, 8], [-10, 96, 0, 104, 4], [24, 98, 34, 108, 7],
];

const BLOCK_PROPS = BLOCKS.map(([bx0, by0, bx1, by1, h], i) => {
  const cx = (bx0 + bx1) * 0.5;
  const cy = (by0 + by1) * 0.5;
  return {
    bx0, by0, bx1, by1, h,
    offset: cx * 0.09 + cy * 0.08 + i * 0.55,
    rate: 0.92 + ((i * 7) % 11) * 0.016,
  };
});

const blockBob = {
  phase: 0,
  speed: 1.05,
  amp: 0.48,
};

const LEFT_SIGN_BLOCK = BLOCK_PROPS[1];   // second-from-bottom on left: [-11, 9, -4, 17, 5]
const RIGHT_SIGN_BLOCK = BLOCK_PROPS[6];  // second-from-bottom on right: [25, 10, 33, 20, 7]
const SIGN_FLOAT_HEIGHT = 0.72;
const SIGN_SINK_DEPTH = 0.06;
const SIGN_RISE_TIME = 0.6875;
const SIGN_SINK_TIME = 0.525;
const ATTRACT_CAM_TRANSITION = 0.45;
const SIGN_FIT_CORNERS = [LEFT_SIGN_BLOCK, RIGHT_SIGN_BLOCK].flatMap(b => {
  const z = GROUND.z + b.h + SIGN_FLOAT_HEIGHT;
  return [
    [b.bx0, b.by0, z],
    [b.bx1, b.by0, z],
    [b.bx0, b.by1, z],
    [b.bx1, b.by1, z],
  ];
});

const CAMERA = {
  wide: { eye: [0, -37, 29], target: [0, -4, 0] },
  tall: { eye: [0, -24, 42], target: [0, -2.5, 0] },
};

const canvas = document.getElementById("glcanvas");
const gl = canvas.getContext("webgl2", { powerPreference: "high-performance" });
if (!gl) throw new Error("WebGL 2 is not supported");
const hasFloatFbo = Boolean(
  gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float")
);
const HDR_INTERNAL_FORMAT = hasFloatFbo ? gl.RGBA16F : gl.RGBA8;
const HDR_TYPE = hasFloatFbo ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;
let contextLost = false;
canvas.addEventListener("webglcontextlost", event => {
  event.preventDefault();
  contextLost = true;
});
canvas.addEventListener("webglcontextrestored", () => {
  location.reload();
});
const applyEscherGPU = createEscherPass(
  gl,
  shaderSources.ESCHER_VERTEX_SHADER,
  shaderSources.ESCHER_FRAGMENT_SHADER,
);

function compile(type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
  return shader;
}

const ATTRIBUTES = { aPosition: 0, aNormal: 1, aTexCoord: 2, aTangent: 3 };

function createProgram(vsSource, fsSource) {
  const prog = gl.createProgram();
  gl.attachShader(prog, compile(gl.VERTEX_SHADER, vsSource));
  gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fsSource));
  for (const name in ATTRIBUTES) gl.bindAttribLocation(prog, ATTRIBUTES[name], name);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  return prog;
}

function getUniforms(prog, names) {
  const uniforms = {};
  for (const name of names) uniforms[name] = gl.getUniformLocation(prog, name);
  return uniforms;
}

const program = createProgram(VERTEX_SHADER, FRAGMENT_SHADER);
const uniforms = getUniforms(program, ["uModelView", "uProjection", "uShadowMatrix", "uTexRepeat", "uLightDir",
  "uLightColor", "uUp", "uFogColor", "uColor", "uEmissive", "uTopEmissive", "uKs", "uShininess",
  "uReflectivity", "uMirror", "uShade", "uMapping", "uTexture", "uShadowMap", "uBoardOrigin", "uBoardX", "uBoardY",
  "uFloorNormal", "uFloorRects", "uFloorEmissive", "uFloorTex0", "uFloorTex1", "uFloorTex2", "uClipPlane",
  "uScreenSize", "uReflection", "uFloorRect", "uArrows", "uArrowCount", "uFloorSpots", "uSpotCount",
  "uFloorBase", "uAmbientScale", "uGridEffect", "uView", "uEnvironment", "uFloorStyle", "uNormalMap",
  "uNormalMapping"]);
gl.useProgram(program);
gl.uniform1i(uniforms.uTexture, 0);
gl.uniform1i(uniforms.uShadowMap, 1);
gl.uniform1i(uniforms.uFloorTex0, 2);
gl.uniform1i(uniforms.uReflection, 3);
gl.uniform1i(uniforms.uFloorTex1, 4);
gl.uniform1i(uniforms.uFloorTex2, 5);
gl.uniform1i(uniforms.uEnvironment, 6);
gl.uniform1i(uniforms.uNormalMap, 7);

const shadowProgram = createProgram(SHADOW_VERTEX_SHADER, SHADOW_FRAGMENT_SHADER);
const uLightMVP = gl.getUniformLocation(shadowProgram, "uLightMVP");

const trailProgram = createProgram(TRAIL_VERTEX_SHADER, TRAIL_FRAGMENT_SHADER);
const trailUniforms = getUniforms(trailProgram, ["uModelView", "uProjection", "uColor"]);


//Original procedural sky
const skyProgram = createProgram(
  SKY_VERTEX_SHADER,
  SKY_FRAGMENT_SHADER2
);

const skyUniforms = getUniforms(skyProgram, [
  "uView", "uProjection", "uFogColor",
  "uSkyColor", "uGridColor", "uTime", "uStarScale", "uConformalSky", "uSkyStyle",
]);

//Conformally transformed sky texture
const textureSkyProgram = createProgram(
  POST_VERTEX_SHADER,
  SKY_FRAGMENT_SHADER
);

const textureSkyUniforms = getUniforms(
  textureSkyProgram,
  ["uSky"]
);

const blurProgram = createProgram(POST_VERTEX_SHADER, BLUR_FRAGMENT_SHADER);
const blurUniforms = getUniforms(blurProgram, ["uImage", "uStep", "uThreshold"]);
gl.useProgram(blurProgram);
gl.uniform1i(blurUniforms.uImage, 0);

const compositeProgram = createProgram(POST_VERTEX_SHADER, COMPOSITE_FRAGMENT_SHADER);
const compositeUniforms = getUniforms(compositeProgram, ["uScene", "uBloom0", "uBloom1", "uBloom2", "uBloom3", "uBloomStrength"]);

gl.useProgram(compositeProgram);
["uScene", "uBloom0", "uBloom1", "uBloom2", "uBloom3"].forEach((name, i) => gl.uniform1i(compositeUniforms[name], i));
gl.uniform1f(compositeUniforms.uBloomStrength, 0.35);

const shadowMap = gl.createTexture();
gl.bindTexture(gl.TEXTURE_2D, shadowMap);
gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SHADOW_MAP_SIZE, SHADOW_MAP_SIZE);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
const shadowFramebuffer = gl.createFramebuffer();
gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFramebuffer);
gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shadowMap, 0);

function createTarget() {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const framebuffer = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  return { texture, framebuffer, width: 1, height: 1 };
}

function createRenderbuffer() {
  const renderbuffer = gl.createRenderbuffer();
  gl.bindRenderbuffer(gl.RENDERBUFFER, renderbuffer);
  return renderbuffer;
}

const sceneTarget = createTarget();


// 
const bloomLevels = [];
for (let i = 0; i < BLOOM_LEVELS; i++)
  // We are doing a pyramid for the bloom: temp stores the 1d horz gaussian result, which is passed to blur for 1d vert gaussian, which is passed to the next smaller level
  bloomLevels.push({ temp: createTarget(), blur: createTarget() });

const colorRenderbuffer = createRenderbuffer();
const depthRenderbuffer = createRenderbuffer();
const maxSamples = IS_MOBILE ? 2 : 4;
const supportedSamples = gl.getInternalformatParameter(gl.RENDERBUFFER, HDR_INTERNAL_FORMAT, gl.SAMPLES);
let samples = 0;
if (supportedSamples) {
  for (let i = 0; i < supportedSamples.length; i++) {
    if (supportedSamples[i] <= maxSamples && supportedSamples[i] > samples) samples = supportedSamples[i];
  }
}
const msaaFramebuffer = gl.createFramebuffer();
gl.bindFramebuffer(gl.FRAMEBUFFER, msaaFramebuffer);
gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, colorRenderbuffer);
gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depthRenderbuffer);

const reflectionTarget = createTarget();
const reflectionDepth = createRenderbuffer();
gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, reflectionDepth);

// bind cubemap's texture so shaders can sample it
const environmentMap = gl.createTexture();
gl.bindTexture(gl.TEXTURE_CUBE_MAP, environmentMap);
gl.texStorage2D(gl.TEXTURE_CUBE_MAP, 1, HDR_INTERNAL_FORMAT, ENVIRONMENT_SIZE, ENVIRONMENT_SIZE);
gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
gl.activeTexture(gl.TEXTURE6);
gl.bindTexture(gl.TEXTURE_CUBE_MAP, environmentMap);
// create FBO
gl.activeTexture(gl.TEXTURE0);
const environmentFramebuffer = gl.createFramebuffer();
gl.bindFramebuffer(gl.FRAMEBUFFER, environmentFramebuffer);
const environmentDepth = createRenderbuffer();
gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, ENVIRONMENT_SIZE, ENVIRONMENT_SIZE);
gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, environmentDepth);
gl.bindFramebuffer(gl.FRAMEBUFFER, null);

function sizeTarget(target, w, h) {
  target.width = w;
  target.height = h;
  gl.bindTexture(gl.TEXTURE_2D, target.texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, HDR_INTERNAL_FORMAT, w, h, 0, gl.RGBA, HDR_TYPE, null);
}

function allocateMsaaBuffers(w, h) {
  // if the sample count is more than zero, use msaa, otherwise use regular ol' renderbuffer
  gl.bindRenderbuffer(gl.RENDERBUFFER, colorRenderbuffer); // where we will store the samples' colors
  if (samples > 0) gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, HDR_INTERNAL_FORMAT, w, h);
  else gl.renderbufferStorage(gl.RENDERBUFFER, HDR_INTERNAL_FORMAT, w, h);  // no msaa
  gl.bindRenderbuffer(gl.RENDERBUFFER, depthRenderbuffer);
  if (samples > 0) gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, w, h);
  else gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
}

function resizeTargets(w, h) {
  allocateMsaaBuffers(w, h);    // anti-alisasing (muultisample)
  gl.bindFramebuffer(gl.FRAMEBUFFER, msaaFramebuffer);
  if (samples > 0 && gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
    samples = 0;
    allocateMsaaBuffers(w, h);
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  sizeTarget(reflectionTarget, Math.max(1, w >> 1), Math.max(1, h >> 1));   // divide by 2
  gl.bindRenderbuffer(gl.RENDERBUFFER, reflectionDepth);
  gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, reflectionTarget.width, reflectionTarget.height);
  sizeTarget(sceneTarget, w, h);
  // pyramid: blur each size, and pass that blur down to the next half size ... repeat
  bloomLevels.forEach((level, i) => {
    const lw = Math.max(1, w >> (i + 1)), lh = Math.max(1, h >> (i + 1));   // divide by 2
    sizeTarget(level.temp, lw, lh); // 1d horz gaus
    sizeTarget(level.blur, lw, lh); // 1d vert gaus
  });
}

// resolve the multisample average and "blit" (copy the pixels into the scene buffer) 
function resolveScene() {
  const w = canvas.width, h = canvas.height;
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, msaaFramebuffer);
  gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, sceneTarget.framebuffer);
  gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
}

function bindAttribute(name, data, size) {
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  gl.vertexAttribPointer(ATTRIBUTES[name], size, gl.FLOAT, false, 0, 0);
  gl.enableVertexAttribArray(ATTRIBUTES[name]);
}

function createMesh({ positions, normals, tangents, texCoords, indices }) {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  bindAttribute("aPosition", positions, 3);
  bindAttribute("aNormal", normals, 3);
  if (tangents) bindAttribute("aTangent", tangents, 3);
  bindAttribute("aTexCoord", texCoords, 2);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
  return { vao, count: indices.length };
}

const cubeMesh = createMesh(createCube());
const cylinderMesh = createMesh(createCylinder(32));
const postMesh = createMesh(createCylinder(12));
const sphereMesh = createMesh(createSphere(32));
const torusMesh = createMesh(createTorus(20, 8, 0.12));
const gameOverSignMesh = createMesh(createTextMesh(["GAME", "OVER"], {
  charWidth: 1.06, charHeight: 1.95, letterGap: 0.22, lineGap: 0.80, strokeX: 0.24, strokeY: 0.30,
}));
const launchDesktopSignMesh = createMesh(createTextMesh(["HOLD", "SPACE", "TO", "LAUNCH"], {
  charWidth: 0.84, charHeight: 1.48, letterGap: 0.18, lineGap: 0.50, strokeX: 0.20, strokeY: 0.24,
}));
const launchMobileSignMesh = createMesh(createTextMesh(["TAP", "LAUNCH"], {
  charWidth: 0.88, charHeight: 2.0, letterGap: 0.18, lineGap: 0.85, strokeX: 0.22, strokeY: 0.29,
}));
const flipperMeshes = new Map();
function getFlipperMesh(f) {
  const key = `${f.length}:${f.radius}`;
  let mesh = flipperMeshes.get(key);
  if (!mesh) {
    mesh = createMesh(createFlipper(f.length, f.radius, 16));
    flipperMeshes.set(key, mesh);
  }
  return mesh;
}

const WALL_POSTS = (() => {
  const seen = new Map();
  for (const w of table.walls) {
    if (w.hidden) continue;
    for (const p of [w.a, w.b]) {
      const key = `${Math.round(p[0] * 1e4)},${Math.round(p[1] * 1e4)}`;
      if (!seen.has(key)) seen.set(key, p);
    }
  }
  return [...seen.values()];
})();

let attractBumpersRef = null;
let attractElements = [];
function getAttractElements() {
  if (attractBumpersRef !== table.bumpers) {
    attractBumpersRef = table.bumpers;
    attractElements = [
      ...table.bumpers.flatMap((bp, index) => {
        if (bp.c[1] >= table.fields[1].y1) return [];
        const onField0 = bp.c[1] < table.fields[0].y1;
        return [{
          kind: "bumper",
          index,
          weight: onField0 ? 1.2 : 0.4,
          spot: [bp.c[0], bp.c[1], bp.r * 1.85],
        }];
      }),
      { kind: "flipper", index: 0, weight: 1.0 },
      { kind: "flipper", index: 1, weight: 1.0 },
      { kind: "flipper", index: 2, weight: 1.0 },
      { kind: "flipper", index: 3, weight: 0.35 },
      { kind: "flipper", index: 4, weight: 0.35 },
    ];
    attract.flashes.length = 0;
    attract.recent.length = 0;
    if (attract.bumpers.length < table.bumpers.length) {
      attract.bumpers = new Float32Array(table.bumpers.length);
    }
  }
  return attractElements;
}

const attract = {
  wasActive: false,
  time: 0,
  nextTrigger: 0,
  flashes: [],
  recent: [],
  bumpers: new Float32Array(table.bumpers.length),
  flippers: new Float32Array(table.flippers.length),
  arrows: new Float32Array(table.arrows.length),
  coilsActive: false,
  coilTime: 0,
  coils: new Float32Array(COIL_RINGS),
  spots: new Float32Array(MAX_FLOOR_SPOTS * 4),
  spotCount: 0,
};

const gridBeat = {
  time: 0,
  beatPhase: 0,
  playBlend: 0,
  energy: 0,
  ceilingScale: 1,
};

function updateGridEffect(dt) {
  gridBeat.time += dt;
  gridBeat.beatPhase = (gridBeat.time * (EDM_BPM / 60)) % 1;

  const targetPlay = game.attract ? 0 : 1;
  gridBeat.playBlend += (targetPlay - gridBeat.playBlend) * smoothFactor(0.12, dt);

  const comboEnergy = clamp((game.multiplier - 1) / 4, 0, 1) * 0.55;
  const multiballEnergy = clamp((game.activeBalls.length - 1) / 6, 0, 0.45);
  const hitKick = table.bumpers.some(bp => bp.lit > 0) ? 0.2 : 0;
  const rushBoost = game.mode === "arcade" && game.timeLeft <= 10 ? 0.2 : 0;
  const targetEnergy = game.attract ? 0 : clamp(comboEnergy + multiballEnergy + hitKick + rushBoost, 0, 1);
  gridBeat.energy += (targetEnergy - gridBeat.energy) * smoothFactor(0.15, dt);

  const kick = Math.exp(-gridBeat.beatPhase * 4.5);
  const offKick = Math.exp(-((gridBeat.beatPhase + 0.5) % 1) * 6.0);
  const attractCeiling = 0.65;
  const playCeiling = 0.9 + 0.65 * kick + 0.3 * offKick * (0.4 + 0.6 * gridBeat.energy) + 0.25 * gridBeat.energy;
  gridBeat.ceilingScale = attractCeiling + (playCeiling - attractCeiling) * gridBeat.playBlend;

  const bobBlend = smoothFactor(0.06, dt);
  const targetBobSpeed = game.attract ? 1.05 : 1.45 + 1.75 * gridBeat.energy;
  const targetBobAmp = game.attract ? 0.48 : 0.62 + 0.93 * gridBeat.energy;
  blockBob.speed += (targetBobSpeed - blockBob.speed) * bobBlend;
  blockBob.amp += (targetBobAmp - blockBob.amp) * bobBlend;
  blockBob.phase += dt * blockBob.speed;
}

function flashEnvelope(age, duration) {
  const t = age / duration;
  if (t <= 0 || t >= 1) return 0;
  if (t < 0.12) {
    const u = t / 0.12;
    return u * (2 - u);
  }
  if (t < 0.38) return 1;
  const k = 1 - (t - 0.38) / 0.62;
  return k * k;
}

function pickAttractElement(elements) {
  const recent = attract.recent;
  let totalWeight = 0;
  for (let i = 0; i < elements.length; i++) {
    if (!recent.includes(i)) totalWeight += elements[i].weight;
  }
  let r = Math.random() * totalWeight;
  for (let i = 0; i < elements.length; i++) {
    if (recent.includes(i)) continue;
    r -= elements[i].weight;
    if (r <= 0) {
      recent.push(i);
      if (recent.length > 2) recent.shift();
      return i;
    }
  }
  return 0;
}

function resetAttractState() {
  attract.time = 0;
  attract.nextTrigger = 0;
  attract.flashes.length = 0;
  attract.recent.length = 0;
  attract.bumpers.fill(0);
  attract.flippers.fill(0);
  attract.arrows.fill(0);
  attract.spots.fill(0);
  attract.spotCount = 0;
}

function resetAttractCoils() {
  attract.coilTime = 0;
  attract.coils.fill(0);
}

function addAttractSpot(x, y, intensity, radius) {
  if (attract.spotCount >= MAX_FLOOR_SPOTS || intensity <= 0.005 || radius <= 0) return;
  const base = attract.spotCount++ * 4;
  attract.spots[base] = x;
  attract.spots[base + 1] = y;
  attract.spots[base + 2] = intensity;
  attract.spots[base + 3] = radius;
}

function updateAttract(dt) {
  if (!game.attract) {
    if (attract.wasActive) {
      attract.wasActive = false;
      resetAttractState();
    }
    return;
  }
  if (!attract.wasActive) {
    attract.wasActive = true;
    resetAttractState();
  }

  const elements = getAttractElements();
  attract.time += dt;
  attract.nextTrigger -= dt;
  if (attract.nextTrigger <= 0) {
    attract.flashes.push({ index: pickAttractElement(elements), age: 0 });
    attract.nextTrigger = ATTRACT_FLASH_INTERVAL * (0.92 + Math.random() * 0.16);
  }

  attract.bumpers.fill(0);
  attract.flippers.fill(0);
  attract.arrows.fill(0);
  attract.spotCount = 0;

  // Random bumper and flipper flashes
  for (let i = attract.flashes.length - 1; i >= 0; i--) {
    const f = attract.flashes[i];
    f.age += dt;
    if (f.age >= ATTRACT_FLASH_DURATION) {
      attract.flashes.splice(i, 1);
      continue;
    }
    const level = flashEnvelope(f.age, ATTRACT_FLASH_DURATION);
    if (level <= 0) continue;
    const el = elements[f.index];
    if (!el) continue;
    if (el.kind === "bumper") {
      attract.bumpers[el.index] = Math.max(attract.bumpers[el.index], level);
      if (el.spot) addAttractSpot(el.spot[0], el.spot[1], level * 0.65, el.spot[2]);
    } else if (el.kind === "flipper") {
      attract.flippers[el.index] = Math.max(attract.flippers[el.index], level);
    }
  }

  // Runway arrow chases (launch lane and top arc, then field 1 center)
  const f0Head = (attract.time * 7.0) % 18 - 1;
  for (let i = 0; i < 14; i++) {
    const behind = f0Head - i;
    if (behind >= -0.6 && behind < 3.0) {
      const w = behind < 0 ? 1 + behind / 0.6 : Math.pow(1 - behind / 3.0, 1.8);
      attract.arrows[i] = w * 0.72;
    }
  }
  const f1Head = (attract.time * 4.6) % 11 - 1;
  for (let i = 0; i < 7; i++) {
    const behind = f1Head - i;
    if (behind >= -0.6 && behind < 2.4) {
      const w = behind < 0 ? 1 + behind / 0.6 : Math.pow(1 - behind / 2.4, 1.8);
      attract.arrows[14 + i] = w * 0.65;
    }
  }

  // Center emblem pulse
  const barPhase = (attract.time * (EDM_BPM / 60) / 6) % 1;
  const breath = 0.5 - 0.5 * Math.cos(barPhase * Math.PI * 2);
  addAttractSpot(CENTER_EMBLEM[0], CENTER_EMBLEM[1], Math.pow(breath, 1.6) * 0.95, 3.0);

  // Bottom dots ping-pong
  const dotPhase = (attract.time * 1.7) % 4;
  const dotHead = dotPhase <= 2 ? dotPhase : 4 - dotPhase;
  for (let d = 0; d < BOTTOM_DOTS.length; d++) {
    const dist = Math.abs(d - dotHead);
    if (dist < 0.85) {
      const w = 0.5 * (1 + Math.cos(Math.PI * dist / 0.85));
      addAttractSpot(BOTTOM_DOTS[d][0], BOTTOM_DOTS[d][1], Math.pow(w, 1.8) * 1.15, 0.6);
    }
  }
}

function updateAttractCoils(dt) {
  if (!showPlungerAttract()) {
    if (attract.coilsActive) {
      attract.coilsActive = false;
      resetAttractCoils();
    }
    return;
  }
  if (!attract.coilsActive) {
    attract.coilsActive = true;
    resetAttractCoils();
  }
  attract.coilTime += dt;

  // Plunger coil wave
  const span = COIL_RINGS - 1;
  const decay = Math.exp(-dt / ATTRACT_COIL_DECAY);
  for (let i = 0; i < COIL_RINGS; i++) {
    attract.coils[i] *= decay;
    if (attract.coils[i] < 0.01) attract.coils[i] = 0;
  }
  const steps = Math.max(1, Math.ceil(dt * ATTRACT_COIL_SPEED * 2));
  const startTime = attract.coilTime - dt;
  for (let s = 1; s <= steps; s++) {
    const t = startTime + (dt * s) / steps;
    const phase = (t * ATTRACT_COIL_SPEED) % (span * 2);
    const head = phase <= span ? phase : span * 2 - phase;
    const stepDecay = Math.exp(-(dt * (steps - s) / steps) / ATTRACT_COIL_DECAY);
    for (let i = 0; i < COIL_RINGS; i++) {
      const dist = Math.abs(i - head);
      if (dist >= 0.85) continue;
      const w = 0.5 * (1 + Math.cos(Math.PI * dist / 0.85));
      attract.coils[i] = Math.max(attract.coils[i], Math.pow(w, 2.2) * stepDecay);
    }
  }
}

function attractCoilBoost(i) {
  const level = attract.coils[i];
  return level * level * 1.4;
}

function createTrailBuffer(name, size) {
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);

  // Two vertices per stored position (the floor is the third vertex of the triangle strip)
  gl.bufferData(gl.ARRAY_BUFFER, TRAIL_LENGTH * 2 * size * 4, gl.DYNAMIC_DRAW);
  gl.vertexAttribPointer(ATTRIBUTES[name], size, gl.FLOAT, false, 0, 0);
  gl.enableVertexAttribArray(ATTRIBUTES[name]);
  return buffer;
}

const trailVao = gl.createVertexArray();
gl.bindVertexArray(trailVao);
const trailPositionBuffer = createTrailBuffer("aPosition", 3);
const trailTexCoordBuffer = createTrailBuffer("aTexCoord", 2);
gl.bindVertexArray(null);
const trailPositions = new Float32Array(TRAIL_LENGTH * 6);
const trailTexCoords = new Float32Array(TRAIL_LENGTH * 4);

let lastVao = null;
let lastTexture = undefined;
let lastNormalMap = undefined;

function resetDrawCache() {
  lastVao = null;
  lastTexture = undefined;
  lastNormalMap = undefined;
}

function loadTexture(url, placeholder = [128, 128, 128, 255]) {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(placeholder));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

  const image = new Image();
  image.onload = () => {
    if (gl.isContextLost()) return;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);  // images start at the top row, texture coordinates at the bottom
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    lastTexture = undefined;
    lastNormalMap = undefined;
  };
  image.onerror = () => console.error(`Failed to load texture: ${url}`);
  image.src = url;
  return texture;
}

const fieldTextures = FIELD_FLOORS.map(url => loadTexture(url));
const gridTexture = loadTexture("textures/neon/grid.png");
const fieldNormalMaps = FIELD_NORMAL_MAPS.map(url => loadTexture(url, FLAT_NORMAL));
const gridNormalMap = loadTexture("textures/neon/grid_normal.png", FLAT_NORMAL);

//skytexture
const palette = structuredClone(PALETTES[0]);

const MATERIALS = {
  playfield: { color: [0.04, 0.05, 0.08], ks: 0.5, shininess: 40, emissive: palette.insert },
  ground: {
    color: [0.02, 0.025, 0.04], ks: 0.2, shininess: 16, emissive: palette.grid, shade: 0.75, texture: gridTexture,
    normalMap: gridNormalMap, repeat: [(GROUND.x1 - GROUND.x0) / GROUND.cell, (GROUND.y1 - GROUND.y0) / GROUND.cell]
  },
  block: { color: [0.06, 0.075, 0.1], ks: 0.2, shininess: 16, top: palette.block, shade: 0.75 },
  cabinet: { color: [0.03, 0.035, 0.05], ks: 0.4, shininess: 40 },
  rail: { color: [0.05, 0.05, 0.06], ks: 0.4, shininess: 40, emissive: palette.rail },
  wall: { color: [0.05, 0.06, 0.09], ks: 0.6, shininess: 60, top: palette.rail },
  bumper: { color: [0.05, 0.06, 0.09], ks: 0.6, shininess: 60 },
  bumperRing: { color: [0, 0, 0], ks: 0, shininess: 1, emissive: palette.bumper },
  bumperCap: { color: [0.05, 0.06, 0.09], ks: 0.6, shininess: 60, top: palette.bumper },
  flipper: { color: [0.1, 0.1, 0.1], ks: 0.4, shininess: 40, emissive: palette.flipper },
  signLaunch: { color: [0.1, 0.1, 0.1], ks: 0.4, shininess: 40, emissive: palette.flipper },
  signGameOver: { color: [0.1, 0.1, 0.1], ks: 0.4, shininess: 40, emissive: palette.bumper },
  coil: { color: [0.05, 0.05, 0.06], ks: 0.6, shininess: 60, emissive: palette.flipper },
  rubber: { color: [0.03, 0.03, 0.04], ks: 0.2, shininess: 24 },
  ball: { color: [0.2, 0.22, 0.26], ks: 1.2, shininess: 160, reflect: 0.8 },
  steel: { color: [0.15, 0.16, 0.18], ks: 0.8, shininess: 80, reflect: 0.4 },
};

const fieldMaterials = fieldTextures.map((texture, i) =>
  ({ ...MATERIALS.playfield, texture, mirror: true, rect: floorRect(i) }));

const smoothFactor = (rate60, dt) => 1 - Math.pow(1 - rate60, dt * 60);

function updatePalette(dt, paletteOverride = -1) {
  const idx = paletteOverride >= 0 ? paletteOverride : clamp(3 - game.balls, 0, PALETTES.length - 1);
  const target = PALETTES[idx];
  const t = smoothFactor(0.04, dt);
  for (const key in palette)
    palette[key].forEach((v, i) => { palette[key][i] = v + (target[key][i] - v) * t; });
}

gl.enable(gl.DEPTH_TEST);

const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const add = (a, b) => a.map((v, i) => v + b[i]);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const smoothstep = t => {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
};
const rect = f => [f.x0, f.y0, f.x1, f.y1];
const center = ([x0, y0, x1, y1]) => [(x0 + x1) / 2, (y0 + y1) / 2, 0];

function fitCorners([x0, y0, x1, y1]) {
  const corners = [];
  for (const x of [x0 - CABINET.rim, x1 + CABINET.rim])
    for (const y of [y0 + CABINET.front, y1 + CABINET.rim])
      for (const z of [CABINET.base, CABINET.wallTop]) corners.push([x, y, z]);
  return corners;
}

function focusBall(targetField = game.field) {
  const onField = game.activeBalls.filter(ball => fieldIndexForY(ball.p[1]) === targetField);
  const pool = onField.length ? onField : game.activeBalls;
  if (!pool.length) return game.ball;
  return pool.reduce((lowest, ball) => (ball.p[1] < lowest.p[1] ? ball : lowest), pool[0]);
}

function fitProjection(view, W, H, insets, corners, zoom, aspectRatio, focusPoint = null, extraCorners = null, extraBlend = 0) {
  let xmin = Infinity, xmax = -Infinity, ymin = Infinity, ymax = -Infinity;
  for (const c of corners) {
    const [x, y, z] = transformPoint(view, c);
    const depth = Math.max(0.1, -z);
    xmin = Math.min(xmin, x / depth); xmax = Math.max(xmax, x / depth);
    ymin = Math.min(ymin, y / depth); ymax = Math.max(ymax, y / depth);
  }
  const projectionWidth = aspectRatio === undefined ? W : H * aspectRatio;
  const margin = 1.04, usable = Math.max(H * 0.25, H - insets.top - insets.bottom);
  let fit = Math.max((xmax - xmin) * margin / projectionWidth, (ymax - ymin) * margin / usable);
  let cx = (xmin + xmax) / 2, cy = (ymin + ymax) / 2;

  if (extraCorners && extraBlend > 0) {
    let exmin = Infinity, exmax = -Infinity, eymin = Infinity, eymax = -Infinity;
    for (const c of extraCorners) {
      const [x, y, z] = transformPoint(view, c);
      const depth = Math.max(0.1, -z);
      exmin = Math.min(exmin, x / depth); exmax = Math.max(exmax, x / depth);
      eymin = Math.min(eymin, y / depth); eymax = Math.max(eymax, y / depth);
    }
    const padX = (exmax - exmin) * 0.035;
    const padY = (eymax - eymin) * 0.035;
    const halfW0 = fit * projectionWidth / 2;
    const halfH0 = fit * usable / 2;
    const targetLeft = Math.min(cx - halfW0, exmin - padX);
    const targetRight = Math.max(cx + halfW0, exmax + padX);
    const targetBottom = Math.min(cy - halfH0, eymin - padY);
    const targetTop = Math.max(cy + halfH0, eymax + padY);
    const fit1 = Math.max((targetRight - targetLeft) / projectionWidth, (targetTop - targetBottom) / usable);
    const cx1 = (targetLeft + targetRight) / 2;
    const cy1 = (targetBottom + targetTop) / 2;
    fit += (fit1 - fit) * extraBlend;
    cx += (cx1 - cx) * extraBlend;
    cy += (cy1 - cy) * extraBlend;
  }

  const s = fit / zoom, slack = Math.max(0, fit - s);
  let fx = cx, fy = cy;
  if (focusPoint && slack > 0) {
    const [bx, by, bz] = transformPoint(multiply(view, board), [focusPoint[0], focusPoint[1], BALL_RADIUS]);
    if (bz < -0.1) {
      fx = clamp(bx / -bz, cx - slack * projectionWidth / 2, cx + slack * projectionWidth / 2);
      fy = clamp(by / -bz, cy - slack * usable / 2, cy + slack * usable / 2);
    }
  }
  const bottom = fy - s * (insets.bottom + usable / 2);
  return frustum(fx - s * projectionWidth / 2, fx + s * projectionWidth / 2, bottom, bottom + s * H, 1, 200);
}

function secondaryFieldIndex(activeField = game.field) {
  const otherFields = [...new Set(game.activeBalls.map(ball => fieldIndexForY(ball.p[1])))]
    .filter(index => index !== activeField);
  if (!otherFields.length) return null;
  return activeField > 0 && otherFields.includes(0) ? 0 : Math.max(...otherFields);
}

function canvasViewport(bounds) {
  const cw = canvas.clientWidth, ch = canvas.clientHeight;
  if (!(cw > 0 && ch > 0 && bounds.width > 0 && bounds.height > 0)) return null;
  const scaleX = canvas.width / cw;
  const scaleY = canvas.height / ch;
  const x0 = clamp(Math.floor(bounds.left * scaleX), 0, canvas.width);
  const x1 = clamp(Math.ceil(bounds.right * scaleX), 0, canvas.width);
  const top = clamp(Math.floor(bounds.top * scaleY), 0, canvas.height);
  const bottom = clamp(Math.ceil(bounds.bottom * scaleY), 0, canvas.height);
  return {
    x: x0, y: canvas.height - bottom, width: x1 - x0, height: bottom - top,
    aspectRatio: bounds.width / bounds.height,
  };
}

let cameraRect = null;
let secondaryCameraRect = null;
let cameraFocus = null;
let chaseEye = null, chaseTarget = null;
let orbitYaw = 0, orbitPitch = 0, orbitElevation = 0;

export function orbitCamera(dx, dy) {
  orbitYaw -= Math.sin(Math.cos(orbitElevation) || 1) * dx * 0.01;
  orbitPitch += dy * 0.01;
}

export function setOrbitCamera(yaw, pitch) {
  orbitYaw = yaw;
  orbitPitch = pitch;
  orbitElevation = 0;
}

export function getOrbitCamera() {
  return { yaw: orbitYaw, pitch: orbitPitch };
}

function orbit(eye, target, pivot) {
  const [x, y, z] = eye.map((v, i) => v - pivot[i]);
  const base = Math.atan2(z, Math.hypot(x, y));
  orbitElevation = clamp(base + orbitPitch, 0.06, Math.PI - 0.06);
  orbitPitch = orbitElevation - base;
  const m = multiply(translate(...pivot), rotateZ(orbitYaw), rotateX(-orbitPitch), translate(-pivot[0], -pivot[1], -pivot[2]));
  return lookAt(transformPoint(m, eye), transformPoint(m, target), transformDirection(m, [0, 0, 1]));
}

function chaseView(dt, ball) {
  const [x, y] = ball.p, vx = ball.v[0];
  const eye = [x + vx * 0.02, y - 3.2, 1.85], target = [x + vx * 0.08, y + 5, 0.4];
  const t = smoothFactor(0.22, dt);
  chaseEye = chaseEye ? lerp(chaseEye, eye, t) : eye;
  chaseTarget = chaseTarget ? lerp(chaseTarget, target, t) : target;
  return orbit(transformPoint(board, chaseEye), transformPoint(board, chaseTarget), transformPoint(board, [x, y, BALL_RADIUS]));
}

const TABLE_CENTER = center(rect(table.fields[0]));
const lightView = lookAt(LIGHTS[0].pos, TABLE_CENTER, [0, 0, 1]);
const lightDir = TABLE_CENTER.map((v, i) => v - LIGHTS[0].pos[i]);
const LIGHT_WORLD_DIRS = LIGHTS.map(l => l.pos.map((v, i) => v - TABLE_CENTER[i]));
const LIGHT_CORNERS = table.fields.flatMap(f =>
  fitCorners(rect(f)).flatMap(([x, y, z]) => [[x, y, z], [x, y - 1.5, z]])
);

function lightProjection() {
  let lo0 = Infinity, lo1 = Infinity, lo2 = Infinity;
  let hi0 = -Infinity, hi1 = -Infinity, hi2 = -Infinity;
  for (let c = 0; c < LIGHT_CORNERS.length; c++) {
    const p = transformPoint(board, LIGHT_CORNERS[c]);
    const t = (GROUND.z - p[2]) / lightDir[2];
    const l0 = transformPoint(lightView, p);
    if (l0[0] < lo0) lo0 = l0[0]; if (l0[0] > hi0) hi0 = l0[0];
    if (l0[1] < lo1) lo1 = l0[1]; if (l0[1] > hi1) hi1 = l0[1];
    if (l0[2] < lo2) lo2 = l0[2]; if (l0[2] > hi2) hi2 = l0[2];
    const l1 = transformPoint(lightView, [p[0] + t * lightDir[0], p[1] + t * lightDir[1], p[2] + t * lightDir[2]]);
    if (l1[0] < lo0) lo0 = l1[0]; if (l1[0] > hi0) hi0 = l1[0];
    if (l1[1] < lo1) lo1 = l1[1]; if (l1[1] > hi1) hi1 = l1[1];
    if (l1[2] < lo2) lo2 = l1[2]; if (l1[2] > hi2) hi2 = l1[2];
  }
  return ortho(lo0, hi0, lo1, hi1, -hi2 - 1, -lo2 + 1);
}

const IDENTITY_MAT = identity();
const SHADOW_BIAS = multiply(translate(0.5, 0.5, 0.5), scale(0.5, 0.5, 0.5));
const ENV_PROJECTION = perspective(Math.PI / 2, 1, 0.1, 200);  // 90 deg FOV
let view, board, lightViewProjection, shadowMatrix;
let mirrorStrength = 0;
let shadowPass = false;
const BLACK = [0, 0, 0];
const ONE_REPEAT = new Float32Array([1, 1]);
const _viewParent = new Float32Array(16);
const _shadowParent = new Float32Array(16);
const _lightParent = new Float32Array(16);
const _mv = new Float32Array(16);
const _sm = new Float32Array(16);
const _blockMat = new Float32Array(16);
const _signMat = identity();
const _flipperFrame = new Float32Array(16);
const _flipperPart = new Float32Array(16);
const _ballMat = new Float32Array(16);
const tintedBallMat = { ...MATERIALS.ball };

function setParent(mat) {
  if (shadowPass) {
    multiplyInto(_lightParent, lightViewProjection, mat);
  } else {
    multiplyInto(_viewParent, view, mat);
    multiplyInto(_shadowParent, shadowMatrix, mat);
  }
}

function draw(mesh, model, mat, boost = 1) {
  if (shadowPass) {
    multiplyInto(_mv, _lightParent, model);
    gl.uniformMatrix4fv(uLightMVP, false, _mv);
  } else {
    multiplyInto(_mv, _viewParent, model);
    multiplyInto(_sm, _shadowParent, model);
    gl.uniformMatrix4fv(uniforms.uModelView, false, _mv);
    gl.uniformMatrix4fv(uniforms.uShadowMatrix, false, _sm);
    gl.uniform3fv(uniforms.uColor, mat.color);
    const e = mat.emissive ?? BLACK;
    gl.uniform3f(uniforms.uEmissive, e[0] * boost, e[1] * boost, e[2] * boost);
    const top = mat.top ?? BLACK;
    gl.uniform3f(uniforms.uTopEmissive, top[0] * boost, top[1] * boost, top[2] * boost);
    gl.uniform1f(uniforms.uKs, mat.ks);
    gl.uniform1f(uniforms.uShininess, mat.shininess);
    gl.uniform1f(uniforms.uReflectivity, mat.reflect ?? 0);
    gl.uniform1f(uniforms.uMirror, mat.mirror ? mirrorStrength : 0);
    gl.uniform1f(uniforms.uShade, mat.shade ?? 0);
    gl.uniform2fv(uniforms.uTexRepeat, mat.repeat ?? ONE_REPEAT);
    gl.uniform1i(uniforms.uMapping, mat.rect ? FLOOR_MAPPING : mat.texture ? EMISSION_MAPPING : NO_MAPPING);
    if (mat.rect) gl.uniform4fv(uniforms.uFloorRect, mat.rect);
    if (mat.texture && mat.texture !== lastTexture) {
      gl.bindTexture(gl.TEXTURE_2D, mat.texture);
      lastTexture = mat.texture;
    }
    gl.uniform1i(uniforms.uNormalMapping, mat.normalMap ? 1 : 0);
    if (mat.normalMap && mat.normalMap !== lastNormalMap) {
      gl.activeTexture(gl.TEXTURE7);
      gl.bindTexture(gl.TEXTURE_2D, mat.normalMap);
      gl.activeTexture(gl.TEXTURE0);
      lastNormalMap = mat.normalMap;
    }
  }
  if (mesh.vao !== lastVao) {
    gl.bindVertexArray(mesh.vao);
    lastVao = mesh.vao;
  }
  gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0);
}

function boxInto(out, x0, y0, z0, x1, y1, z1) {
  out[0] = (x1 - x0) * 0.5; out[1] = 0; out[2] = 0; out[3] = 0;
  out[4] = 0; out[5] = (y1 - y0) * 0.5; out[6] = 0; out[7] = 0;
  out[8] = 0; out[9] = 0; out[10] = (z1 - z0) * 0.5; out[11] = 0;
  out[12] = (x0 + x1) * 0.5; out[13] = (y0 + y1) * 0.5; out[14] = (z0 + z1) * 0.5; out[15] = 1;
  return out;
}

const box = (x0, y0, z0, x1, y1, z1) => boxInto(new Float32Array(16), x0, y0, z0, x1, y1, z1);

const upright = rotateX(Math.PI / 2);
const post = (x, y, r, z0, h) => multiply(translate(x, y, z0 + h / 2), upright, scale(r, h / 2, r));

function split(a, b, holes) {
  const pieces = [];
  for (const [h0, h1] of holes) { pieces.push([a, h0]); a = h1; }
  return [...pieces, [a, b]];
}

const STATIC_CABINETS = table.fields.map((field, i) => {
  const { x0, y0, x1, y1 } = field;
  const { rim, front, wallTop, floor, base } = CABINET;
  const y = i === 0 ? y0 + front : y0;
  const holes = table.gates.filter(g => g.below === field)
    .map(g => [g.x - GATE_HALF - WALL_THICK / 2, g.x + GATE_HALF + WALL_THICK / 2]);
  const solidBoxes = [
    [x0 - rim, y, base, x1 + rim, y1 + rim, floor],
    ...holes.map(([h0, h1]) => [h0, y1, floor, h1, y1 + rim, 0]),
  ];
  const walls = [
    [x0 - rim, y, x0, y1 + rim],
    [x1, y, x1 + rim, y1 + rim],
    ...split(x0, x1, holes).map(([a, b]) => [a, y1, b, y1 + rim]),
  ];
  if (i === 0) walls.push([x0 - rim, y - 0.4, x1 + rim, y]);
  for (const [a0, b0, a1, b1] of walls) solidBoxes.push([a0, b0, floor, a1, b1, wallTop]);

  const e = 0.16, X0 = x0 - rim, X1 = x1 + rim, Y0 = i === 0 ? y - 0.4 : y, Y1 = y1 + rim;
  const rails = [
    [X0, Y0, X0 + e, Y1],
    [X1 - e, Y0, X1, Y1],
    ...split(X0, X1, holes).map(([a, b]) => [a, Y1 - e, b, Y1]),
  ];
  if (i === 0) rails.push([X0, Y0, X1, Y0 + e]);
  return {
    floorModel: box(x0, y, floor, x1, y1, 0),
    solidModels: solidBoxes.map(b => box(...b)),
    railModels: rails.map(([a0, b0, a1, b1]) => box(a0, b0, wallTop, a1, b1, wallTop + 0.05)),
  };
});

const STATIC_WALLS = table.walls
  .filter(w => !w.hidden)
  .map(({ a, b }) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
    return multiply(
      translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, WALL_HEIGHT / 2),
      rotateZ(angle),
      scale(len / 2, WALL_THICK / 2, WALL_HEIGHT / 2),
    );
  });

const STATIC_WALL_POSTS = WALL_POSTS.map(([x, y]) => post(x, y, WALL_THICK / 2, 0, WALL_HEIGHT));

const bumperModels = new WeakMap();
function getBumperModels(bp) {
  let m = bumperModels.get(bp);
  if (!m) {
    m = {
      body: post(bp.c[0], bp.c[1], bp.r * 0.90, 0, 0.95),
      ring: post(bp.c[0], bp.c[1], bp.r * 1.02, 0.12, 0.28),
      cap: post(bp.c[0], bp.c[1], bp.r * 0.75, 0.95, 0.14),
    };
    bumperModels.set(bp, m);
  }
  return m;
}

const FLIPPER_PIN_MATRIX = post(0, 0, 0.22, FLIPPER_HEIGHT, 0.08);
const PLUNGER_X = (LANE_X + table.fields[0].x1) / 2;
const STATIC_COILS = Array.from({ length: COIL_RINGS }, (_, i) =>
  multiply(translate(PLUNGER_X, COIL_START + i * COIL_SPACING, BALL_RADIUS), scale(COIL_RADIUS, COIL_RADIUS, COIL_RADIUS))
);
const GROUND_MATRIX = box(GROUND.x0, GROUND.y0, GROUND.z - 0.2, GROUND.x1, GROUND.y1, GROUND.z);

function drawCabinet(cab, i) {
  draw(cubeMesh, cab.floorModel, fieldMaterials[i]);
  for (let j = 0; j < cab.solidModels.length; j++) draw(cubeMesh, cab.solidModels[j], MATERIALS.cabinet);
  const railBoost = game.attract ? ATTRACT_DIM_EMISSIVE : 1;
  for (let j = 0; j < cab.railModels.length; j++) draw(cubeMesh, cab.railModels[j], MATERIALS.rail, railBoost);
}

function drawBumper(bp, i) {
  const flash = game.attract ? (attract.bumpers[i] ?? 0) * 2.6 : 1 + bp.lit * 25;
  const m = getBumperModels(bp);
  draw(cylinderMesh, m.body, MATERIALS.bumper);
  draw(cylinderMesh, m.ring, MATERIALS.bumperRing, flash);
  draw(cylinderMesh, m.cap, MATERIALS.bumperCap, flash);
}

function drawFlipper(f, i) {
  const mesh = getFlipperMesh(f);
  const worldAngle = f.side > 0 ? f.angle : Math.PI - f.angle;
  const c = Math.cos(worldAngle), s = Math.sin(worldAngle);
  _flipperFrame[0] = c; _flipperFrame[1] = s; _flipperFrame[2] = 0; _flipperFrame[3] = 0;
  _flipperFrame[4] = -s; _flipperFrame[5] = c; _flipperFrame[6] = 0; _flipperFrame[7] = 0;
  _flipperFrame[8] = 0; _flipperFrame[9] = 0; _flipperFrame[10] = 1; _flipperFrame[11] = 0;
  _flipperFrame[12] = f.pivot[0]; _flipperFrame[13] = f.pivot[1]; _flipperFrame[14] = 0; _flipperFrame[15] = 1;

  const h = FLIPPER_HEIGHT;
  const boost = game.attract
    ? Math.max(attract.flippers[i] * 1.7, f.pressed ? 1.6 : 0)
    : (f.pressed ? 1.6 : 1);

  _flipperPart.set(_flipperFrame);
  _flipperPart[10] = 0.25;
  draw(mesh, _flipperPart, MATERIALS.rubber);

  _flipperPart[10] = h - 0.25;
  _flipperPart[14] = 0.25;
  draw(mesh, _flipperPart, MATERIALS.flipper, boost);

  multiplyInto(_flipperPart, _flipperFrame, FLIPPER_PIN_MATRIX);
  draw(cylinderMesh, _flipperPart, MATERIALS.steel);
}

function drawPlunger() {
  const flash = 3 * game.launch / LAUNCH_FLASH;
  for (let i = 0; i < COIL_RINGS; i++) {
    const boost = showPlungerAttract()
      ? attractCoilBoost(i)
      : 0.04 + 0.5 * clamp(game.charge * COIL_RINGS - i, 0, 1) + flash;
    draw(torusMesh, STATIC_COILS[i], MATERIALS.coil, boost);
  }
}

function drawBall(ball) {
  const r = ball.rotation;
  _ballMat[0] = r[0] * BALL_RADIUS; _ballMat[1] = r[1] * BALL_RADIUS; _ballMat[2] = r[2] * BALL_RADIUS; _ballMat[3] = 0;
  _ballMat[4] = r[4] * BALL_RADIUS; _ballMat[5] = r[5] * BALL_RADIUS; _ballMat[6] = r[6] * BALL_RADIUS; _ballMat[7] = 0;
  _ballMat[8] = r[8] * BALL_RADIUS; _ballMat[9] = r[9] * BALL_RADIUS; _ballMat[10] = r[10] * BALL_RADIUS; _ballMat[11] = 0;
  _ballMat[12] = ball.p[0]; _ballMat[13] = ball.p[1]; _ballMat[14] = BALL_RADIUS; _ballMat[15] = 1;
  let material = MATERIALS.ball;
  if (ball.tint) {
    tintedBallMat.color = ball.tint;
    material = tintedBallMat;
  }
  draw(sphereMesh, _ballMat, material);
}

function drawScene(withBall = true) {
  setParent(board);
  for (let i = 0; i < STATIC_CABINETS.length; i++) drawCabinet(STATIC_CABINETS[i], i);
  const wallBoost = game.attract ? ATTRACT_DIM_EMISSIVE : 1;
  for (let i = 0; i < STATIC_WALLS.length; i++) draw(cubeMesh, STATIC_WALLS[i], MATERIALS.wall, wallBoost);
  for (let i = 0; i < STATIC_WALL_POSTS.length; i++) draw(postMesh, STATIC_WALL_POSTS[i], MATERIALS.wall, wallBoost);
  for (let i = 0; i < table.bumpers.length; i++) drawBumper(table.bumpers[i], i);
  for (let i = 0; i < table.flippers.length; i++) drawFlipper(table.flippers[i], i);
  drawPlunger();
  if (withBall) {
    for (let i = 0; i < game.activeBalls.length; i++) drawBall(game.activeBalls[i]);
  }
}

function blockBobOffset(b) {
  const p = blockBob.phase * b.rate + b.offset;
  const wave = 0.78 * Math.sin(p) + 0.22 * Math.sin(p * 1.73 + 1.1);
  return wave * blockBob.amp;
}

const signs = {
  leftProgress: 0,
  rightProgress: 0,
};
let attractCamProgress = null;
let isTouchMode = IS_MOBILE;

function stepSignProgress(current, target, dt) {
  const duration = target > current ? SIGN_RISE_TIME : SIGN_SINK_TIME;
  const step = dt / duration;
  if (current < target) return Math.min(target, current + step);
  if (current > target) return Math.max(target, current - step);
  return current;
}

function showLaunchSign() {
  return game.attract || game.state === "ready";
}

function showPlungerAttract() {
  return showLaunchSign() && !game.charging;
}

function updateSigns(dt) {
  const launchVisible = showLaunchSign();
  signs.leftProgress = stepSignProgress(signs.leftProgress, game.state === "over" ? 1 : 0, dt);
  signs.rightProgress = stepSignProgress(signs.rightProgress, launchVisible ? 1 : 0, dt);

  const targetCam = launchVisible ? 1 : 0;
  if (attractCamProgress === null) attractCamProgress = targetCam;
  else {
    const camStep = dt / ATTRACT_CAM_TRANSITION;
    if (attractCamProgress < targetCam) attractCamProgress = Math.min(targetCam, attractCamProgress + camStep);
    else if (attractCamProgress > targetCam) attractCamProgress = Math.max(targetCam, attractCamProgress - camStep);
  }
}

function signElevation(progress) {
  return -SIGN_SINK_DEPTH + (SIGN_FLOAT_HEIGHT + SIGN_SINK_DEPTH) * smoothstep(progress);
}

function drawSign(mesh, block, progress, material, boost) {
  const elev = signElevation(progress);
  if (elev <= 0.005) return;
  const topZ = GROUND.z + block.h + blockBobOffset(block);
  const emergeFade = smoothstep(clamp(elev / (SIGN_FLOAT_HEIGHT * 0.25), 0, 1));
  _signMat[12] = (block.bx0 + block.bx1) * 0.5;
  _signMat[13] = (block.by0 + block.by1) * 0.5;
  _signMat[14] = topZ + elev;
  draw(mesh, _signMat, material, boost * emergeFade);
}

function drawSigns() {
  setParent(IDENTITY_MAT);
  const breath = 0.5 - 0.5 * Math.cos(gridBeat.time * (EDM_BPM / 60) * Math.PI);
  const pulse = 0.84 + 0.34 * breath;
  const chargeBoost = showLaunchSign() ? 0.45 * game.charge : 0;
  drawSign(gameOverSignMesh, LEFT_SIGN_BLOCK, signs.leftProgress, MATERIALS.signGameOver, pulse);
  drawSign(
    isTouchMode ? launchMobileSignMesh : launchDesktopSignMesh,
    RIGHT_SIGN_BLOCK,
    signs.rightProgress,
    MATERIALS.signLaunch,
    pulse + chargeBoost,
  );
}

function drawWorld() {
  const { z } = GROUND;
  setParent(IDENTITY_MAT);
  draw(cubeMesh, GROUND_MATRIX, MATERIALS.ground);
  for (let i = 0; i < BLOCK_PROPS.length; i++) {
    const b = BLOCK_PROPS[i];
    draw(cubeMesh, boxInto(_blockMat, b.bx0, b.by0, z - 2.0, b.bx1, b.by1, z + b.h + blockBobOffset(b)), MATERIALS.block);
  }
  drawSigns();
}

let skyTime = 0;

function drawSky2(projection, starScale = STAR_SCALE) {
  gl.useProgram(skyProgram);
  gl.uniformMatrix4fv(skyUniforms.uView, false, view);
  gl.uniformMatrix4fv(skyUniforms.uProjection, false, projection);
  gl.uniform3fv(skyUniforms.uFogColor, palette.fog);
  gl.uniform3fv(skyUniforms.uSkyColor, palette.sky);
  gl.uniform3f(
    skyUniforms.uGridColor,
    palette.grid[0] * gridBeat.ceilingScale,
    palette.grid[1] * gridBeat.ceilingScale,
    palette.grid[2] * gridBeat.ceilingScale,
  );
  gl.uniform1f(skyUniforms.uTime, skyTime);
  gl.uniform1f(skyUniforms.uStarScale, starScale);
  const skyStyle = conformalSky !== null ? activeSkyStyle : SKY_GRID;
  gl.uniform1i(skyUniforms.uSkyStyle, skyStyle);
  if (skyStyle !== SKY_GRID) {
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, conformalSky);
    gl.uniform1i(skyUniforms.uConformalSky, 0);
  }
  gl.disable(gl.DEPTH_TEST);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.enable(gl.DEPTH_TEST);
  gl.useProgram(program);
  resetDrawCache();
}

function floorRect(i) {
  const { x0, y0, x1, y1 } = table.fields[i];
  return [x0, i === 0 ? y0 + CABINET.front : y0, x1, y1];
}

const FLOOR_RECTS_FLAT = new Float32Array(table.fields.flatMap((_, i) => floorRect(i)));
gl.useProgram(program);
gl.uniform4fv(uniforms.uFloorRects, FLOOR_RECTS_FLAT);
const _floorView = new Float32Array(16);
const lightDirData = new Float32Array(LIGHTS.length * 3);
const lightColorData = new Float32Array(LIGHTS.length * 3);
const viewMat3 = new Float32Array(9);
const activeArrowsData = new Float32Array(MAX_ARROWS * 3);

function setView(matrix, clipPlane) {
  view = matrix;
  multiplyInto(_floorView, view, board);
  for (let i = 0; i < LIGHT_WORLD_DIRS.length; i++) {
    const dir = LIGHT_WORLD_DIRS[i];
    lightDirData[i * 3] = view[0] * dir[0] + view[4] * dir[1] + view[8] * dir[2];
    lightDirData[i * 3 + 1] = view[1] * dir[0] + view[5] * dir[1] + view[9] * dir[2];
    lightDirData[i * 3 + 2] = view[2] * dir[0] + view[6] * dir[1] + view[10] * dir[2];
  }
  gl.uniform3fv(uniforms.uLightDir, lightDirData);
  gl.uniform3f(uniforms.uUp, view[8], view[9], view[10]);
  gl.uniform3f(uniforms.uBoardOrigin, _floorView[12], _floorView[13], _floorView[14]);
  gl.uniform3f(uniforms.uBoardX, _floorView[0], _floorView[1], _floorView[2]);
  gl.uniform3f(uniforms.uBoardY, _floorView[4], _floorView[5], _floorView[6]);
  gl.uniform3f(uniforms.uFloorNormal, _floorView[8], _floorView[9], _floorView[10]);
  gl.uniform4fv(uniforms.uClipPlane, clipPlane);
  viewMat3[0] = view[0]; viewMat3[1] = view[1]; viewMat3[2] = view[2];
  viewMat3[3] = view[4]; viewMat3[4] = view[5]; viewMat3[5] = view[6];
  viewMat3[6] = view[8]; viewMat3[7] = view[9]; viewMat3[8] = view[10];
  gl.uniformMatrix3fv(uniforms.uView, false, viewMat3);
}

function drawEnvironment() {

  const envPos = game.activeBalls.length === 1
    ? game.activeBalls[0].p
    : center(rect(table.fields[game.field]));

  // put camera at the ball
  const eye = transformPoint(board, [envPos[0], envPos[1], BALL_RADIUS]);
  gl.bindFramebuffer(gl.FRAMEBUFFER, environmentFramebuffer);
  gl.viewport(0, 0, ENVIRONMENT_SIZE, ENVIRONMENT_SIZE);
  gl.activeTexture(gl.TEXTURE6);
  gl.bindTexture(gl.TEXTURE_CUBE_MAP, null);
  gl.activeTexture(gl.TEXTURE0);
  gl.uniformMatrix4fv(uniforms.uProjection, false, ENV_PROJECTION);

  // loop over all 6 cubemap faces and render the scene onto each face
  CUBE_FACES.forEach(({ dir, up }, i) => {
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, environmentMap, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    setView(lookAt(eye, add(eye, dir), up), NO_CLIP);
    drawSky2(ENV_PROJECTION, ENVIRONMENT_STAR_SCALE);   // render sky
    drawScene(false);                                   // render scene
  });
  gl.activeTexture(gl.TEXTURE6);
  gl.bindTexture(gl.TEXTURE_CUBE_MAP, environmentMap);
  gl.activeTexture(gl.TEXTURE0);
}

function drawMirror(camera, mirror, projection) {
  const n = transformDirection(multiply(camera, board), [0, 0, 1]);
  const p = transformPoint(multiply(camera, board), [0, 0, 0]);
  gl.bindFramebuffer(gl.FRAMEBUFFER, reflectionTarget.framebuffer);
  gl.viewport(0, 0, reflectionTarget.width, reflectionTarget.height);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.activeTexture(gl.TEXTURE3);
  gl.bindTexture(gl.TEXTURE_2D, null);
  gl.activeTexture(gl.TEXTURE0);
  setView(multiply(camera, mirror), [-n[0], -n[1], -n[2], n[0] * p[0] + n[1] * p[1] + n[2] * p[2] - 0.01]);
  drawSky2(projection);
  drawScene();
  drawWorld();
  gl.activeTexture(gl.TEXTURE3);
  gl.bindTexture(gl.TEXTURE_2D, reflectionTarget.texture);
  gl.activeTexture(gl.TEXTURE0);
}

const TRAIL_STEP = 1 / 60;
const trails = new Map();

export function resetRenderTracking() {
  trails.clear();
  cameraFocus = null;
  chaseEye = chaseTarget = null;
}

function updateTrail(dt) {
  if (game.state !== "play") {
    trails.clear();
    return;
  }

  for (const ball of trails.keys()) if (!game.activeBalls.includes(ball)) trails.delete(ball);
  for (const ball of game.activeBalls) {
    let trail = trails.get(ball);
    if (!trail) {
      trails.set(ball, { points: [[...ball.p]], elapsed: 0 });
      continue;
    }

    trail.elapsed += dt;
    while (trail.elapsed >= TRAIL_STEP) {
      trail.elapsed -= TRAIL_STEP;
      trail.points.unshift([...ball.p]);  // insert and shift everything back by one
      if (trail.points.length > TRAIL_LENGTH) trail.points.pop(); // retire the last position
    }
    trail.points[0][0] = ball.p[0];
    trail.points[0][1] = ball.p[1];
  }
}

function drawTrailPoints(trail, projection) {
  // draw triangle strip
  if (trail.length < 2) return;
  for (let i = 0; i < trail.length; i++) {
    const [x, y] = trail[i];
    const [ax, ay] = trail[Math.max(i - 1, 0)], [bx, by] = trail[Math.min(i + 1, trail.length - 1)];
    const len = Math.hypot(ax - bx, ay - by) || 1; // len between point A and point B; or 1 for whern ball stands still
    const age = i / (TRAIL_LENGTH - 1), w = TRAIL_WIDTH * (1 - age);  // width decreases by age and fade increases with age
    const nx = -(ay - by) / len * w, ny = (ax - bx) / len * w;    // rotate 90 deg, perpendicular to the original motion
    const pOff = i * 6;
    trailPositions[pOff] = x + nx; trailPositions[pOff + 1] = y + ny; trailPositions[pOff + 2] = BALL_RADIUS;
    trailPositions[pOff + 3] = x - nx; trailPositions[pOff + 4] = y - ny; trailPositions[pOff + 5] = BALL_RADIUS;
    const tOff = i * 4; // 4 floats per i
    trailTexCoords[tOff] = age; trailTexCoords[tOff + 1] = 1;
    trailTexCoords[tOff + 2] = age; trailTexCoords[tOff + 3] = -1;
  }
  gl.useProgram(trailProgram);
  gl.uniformMatrix4fv(trailUniforms.uModelView, false, _floorView);
  gl.uniformMatrix4fv(trailUniforms.uProjection, false, projection);
  gl.uniform3fv(trailUniforms.uColor, palette.trail);
  gl.bindBuffer(gl.ARRAY_BUFFER, trailPositionBuffer);
  gl.bufferSubData(gl.ARRAY_BUFFER, 0, trailPositions, 0, trail.length * 6);
  gl.bindBuffer(gl.ARRAY_BUFFER, trailTexCoordBuffer);
  gl.bufferSubData(gl.ARRAY_BUFFER, 0, trailTexCoords, 0, trail.length * 4);
  gl.bindVertexArray(trailVao);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE);
  gl.depthMask(false);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, trail.length * 2);
  gl.depthMask(true);
  gl.disable(gl.BLEND);
  resetDrawCache();
}

function drawTrail(projection) {
  for (const { points } of trails.values()) drawTrailPoints(points, projection);
}

function blurPass(source, target, step, threshold) {
  // the same step on smaller texture sizes have a greater blur spread  
  gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer);
  gl.viewport(0, 0, target.width, target.height);
  gl.bindTexture(gl.TEXTURE_2D, source.texture);
  gl.uniform2fv(blurUniforms.uStep, step);
  gl.uniform1f(blurUniforms.uThreshold, threshold);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

function drawBloom() {
  gl.useProgram(blurProgram);
  gl.activeTexture(gl.TEXTURE0);
  let source = sceneTarget, threshold = BLOOM_THRESHOLD;
  for (const level of bloomLevels) {
    blurPass(source, level.temp, [1 / level.temp.width, 0], threshold); // step 1/width horz
    blurPass(level.temp, level.blur, [0, 1 / level.blur.height], 0);
    source = level.blur;
    threshold = 0;
  }
}

function drawComposite(bloomEnabled = true) {
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.useProgram(compositeProgram);
  gl.uniform1f(compositeUniforms.uBloomStrength, bloomEnabled ? 0.35 : 0.0);
  [sceneTarget, ...bloomLevels.map(level => level.blur)].forEach((target, i) => {
    gl.activeTexture(gl.TEXTURE0 + i);
    gl.bindTexture(gl.TEXTURE_2D, target.texture);
  });
  gl.activeTexture(gl.TEXTURE0);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

function projectPopups(viewProj) {
  if (!game.popups.length) return;
  for (const p of game.popups) {
    const x = p.x, y = p.y, z = 1.0 + p.age * 1.6;
    const cx = viewProj[0] * x + viewProj[4] * y + viewProj[8] * z + viewProj[12];
    const cy = viewProj[1] * x + viewProj[5] * y + viewProj[9] * z + viewProj[13];
    const cw = viewProj[3] * x + viewProj[7] * y + viewProj[11] * z + viewProj[15];
    if (cw > 0.01) {
      p.sx = (cx / cw * 0.5 + 0.5) * 100;
      p.sy = (0.5 - cy / cw * 0.5) * 100;
    } else {
      p.sx = null;
      p.sy = null;
    }
  }
}

function drawSecondaryView(fieldIndex, viewport, trailOn, dt, mainCamera, mainProjection) {
  const field = rect(table.fields[fieldIndex]);
  secondaryCameraRect = secondaryCameraRect
    ? lerp(secondaryCameraRect, field, smoothFactor(0.08, dt))
    : field;
  const c = center(secondaryCameraRect);
  const tall = Math.min(1, Math.max(0, (1.1 - viewport.width / viewport.height) / 0.6));
  const target = add(c, lerp(CAMERA.wide.target, CAMERA.tall.target, tall));
  const eye = add(c, lerp(CAMERA.wide.eye, CAMERA.tall.eye, tall));
  const camera = lookAt(eye, target, [0, 0, 1]);
  const projection = fitProjection(
    camera, viewport.width, viewport.height, { top: 0, bottom: 0 },
    fitCorners(secondaryCameraRect), 1, viewport.aspectRatio,
  );
  const previousViewport = gl.getParameter(gl.VIEWPORT);
  const previousScissor = gl.getParameter(gl.SCISSOR_BOX);
  const hadScissor = gl.isEnabled(gl.SCISSOR_TEST);
  const previousMirrorStrength = mirrorStrength;

  try {
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(viewport.x, viewport.y, viewport.width, viewport.height);
    gl.viewport(viewport.x, viewport.y, viewport.width, viewport.height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(program);
    resetDrawCache();
    setView(camera, NO_CLIP);
    gl.uniformMatrix4fv(uniforms.uProjection, false, projection);
    gl.uniform2f(uniforms.uScreenSize, viewport.width, viewport.height);
    drawConfiguredSky(projection);

    mirrorStrength = 0;
    drawScene();
    drawWorld();
    if (trailOn) drawTrail(projection);
  } finally {
    mirrorStrength = previousMirrorStrength;
    gl.useProgram(program);
    resetDrawCache();
    setView(mainCamera, NO_CLIP);
    gl.uniformMatrix4fv(uniforms.uProjection, false, mainProjection);
    gl.uniform2f(uniforms.uScreenSize, canvas.width, canvas.height);
    gl.viewport(...previousViewport);
    gl.scissor(...previousScissor);
    if (hadScissor) gl.enable(gl.SCISSOR_TEST);
    else gl.disable(gl.SCISSOR_TEST);
  }
}

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
  const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
  const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
  if (canvas.width === w && canvas.height === h) return;
  canvas.width = w;
  canvas.height = h;
  resizeTargets(w, h);
}


function drawSky(texture) {
  if (!texture) return;

  //Draw sky behind everything.
  gl.disable(gl.DEPTH_TEST);
  gl.depthMask(false);

  gl.useProgram(textureSkyProgram);

  //Use the conformally transformed screen as the sky texture.
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.uniform1i(textureSkyUniforms.uSky, 0);

  //Draw fullscreen triangle.
  gl.bindVertexArray(null);
  gl.drawArrays(gl.TRIANGLES, 0, 3);

  //Restore state for normal 3D rendering.
  gl.depthMask(true);
  gl.enable(gl.DEPTH_TEST);
  gl.useProgram(program);
  resetDrawCache();
}

let conformalSky = null;
let activeSkyStyle = SKY_2D;
let shadowCleared = false;
let envFrameCount = 0;
let lastEnvField = -1;
let lastEnvAttract = null;
let lastEnvPaletteIdx = -1;
let lastEnvSkyStyle = -1;

function drawConfiguredSky(projection) {
  if (activeSkyStyle === SKY_2D) drawSky(conformalSky);
  else drawSky2(projection);
}

export function render(dt, insets, ballCam, zoom, dev = {}) {
  if (contextLost || gl.isContextLost()) return;
  const bloomOn = dev.bloom ?? true;
  const trailOn = dev.trail ?? true;
  const shadowsOn = dev.shadows ?? true;
  const paletteOverride = dev.palette ?? -1;
  const strength = dev.mirror ?? 0.25;
  const floorStyle = dev.floor ?? CIRCUIT_FLOOR;
  const skyStyle = dev.sky ?? SKY_2D;
  const conformalActive = Boolean(dev.escherParams?.enabled) && conformalSky !== null;
  activeSkyStyle = skyStyle !== SKY_GRID && conformalActive ? skyStyle : SKY_GRID;
  const simDt = dev.simDt ?? dt;
  isTouchMode = dev.touch ?? IS_MOBILE;

  resize();
  const viewFieldOverride = dev.viewField ?? -1;
  const activeField = viewFieldOverride >= 0 && viewFieldOverride < table.fields.length
    ? viewFieldOverride
    : game.field;
  const insetMode = dev.inset ?? -1;
  const secondaryField = insetMode >= 0 ? insetMode : secondaryFieldIndex(activeField);
  dev.secondaryView?.setField(secondaryField);
  const insetBounds = secondaryField === null ? null : dev.secondaryView?.getBounds();
  const insetViewport = insetBounds ? canvasViewport(insetBounds) : null;
  if (secondaryField === null || !insetViewport) secondaryCameraRect = null;
  const effectivePalette = paletteOverride >= 0
    ? paletteOverride
    : (game.mode === "arcade" ? currentLevelConfig().palette : -1);
  updatePalette(dt, effectivePalette);
  updateAttract(dt);
  updateAttractCoils(dt);
  updateGridEffect(dt);
  updateSigns(dt);
  updateTrail(simDt);
  const field = rect(table.fields[activeField]);
  cameraRect = cameraRect ? lerp(cameraRect, field, smoothFactor(0.08, dt)) : field;
  const c = center(cameraRect);
  board = multiply(translate(c[0], c[1], 0), rotateY(game.tilt[0]), rotateX(-game.tilt[1]), translate(-c[0], -c[1], 0));

  if (shadowsOn || !shadowMatrix) {
    lightViewProjection = multiply(lightProjection(), lightView);
    shadowMatrix = multiply(SHADOW_BIAS, lightViewProjection);
  }

  if (shadowsOn) {
    shadowCleared = false;
    gl.useProgram(shadowProgram);
    resetDrawCache();
    gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFramebuffer);
    gl.viewport(0, 0, SHADOW_MAP_SIZE, SHADOW_MAP_SIZE);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(2, 4);
    shadowPass = true;
    drawScene();
    shadowPass = false;
    gl.disable(gl.POLYGON_OFFSET_FILL);
  } else if (!shadowCleared) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFramebuffer);
    gl.viewport(0, 0, SHADOW_MAP_SIZE, SHADOW_MAP_SIZE);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    shadowCleared = true;
  }

  const trackedBall = focusBall(activeField);
  const hasBallOnActive = viewFieldOverride < 0
    || game.activeBalls.some(ball => fieldIndexForY(ball.p[1]) === activeField);
  const targetFocus = hasBallOnActive ? trackedBall.p : [c[0], c[1]];
  cameraFocus = cameraFocus
    ? lerp(cameraFocus, targetFocus, smoothFactor(0.18, dt))
    : [...targetFocus];

  let camera, projection;
  if (ballCam) {
    camera = chaseView(dt, trackedBall);
    projection = perspective(2 * Math.atan(Math.tan(65 * Math.PI / 360) / zoom), canvas.width / canvas.height, 0.2, 120);
  } else {
    chaseEye = chaseTarget = null;
    const tall = Math.min(1, Math.max(0, (1.1 - canvas.width / canvas.height) / 0.6));
    const target = add(c, lerp(CAMERA.wide.target, CAMERA.tall.target, tall));
    camera = orbit(add(c, lerp(CAMERA.wide.eye, CAMERA.tall.eye, tall)), target, target);
    const attractCamBlend = smoothstep(attractCamProgress);
    projection = fitProjection(
      camera, canvas.clientWidth, canvas.clientHeight, insets,
      fitCorners(cameraRect), zoom, undefined, cameraFocus,
      SIGN_FIT_CORNERS, attractCamBlend,
    );
  }

  gl.useProgram(program);
  resetDrawCache();
  gl.uniformMatrix4fv(uniforms.uProjection, false, projection);
  gl.uniform2f(uniforms.uScreenSize, canvas.width, canvas.height);
  const lightScale = game.attract ? ATTRACT_LIGHT_SCALE : 1;
  for (let i = 0; i < LIGHTS.length; i++) {
    const col = LIGHTS[i].color;
    lightColorData[i * 3] = col[0] * lightScale;
    lightColorData[i * 3 + 1] = col[1] * lightScale;
    lightColorData[i * 3 + 2] = col[2] * lightScale;
  }
  gl.uniform3fv(uniforms.uLightColor, lightColorData);
  gl.uniform1f(uniforms.uAmbientScale, game.attract ? ATTRACT_AMBIENT_SCALE : 1);
  gl.uniform1f(uniforms.uFloorBase, game.attract ? ATTRACT_FLOOR_DIM : 1);
  gl.uniform3f(uniforms.uGridEffect, gridBeat.beatPhase, gridBeat.playBlend, gridBeat.energy);
  gl.uniform3fv(uniforms.uFogColor, palette.fog);
  gl.uniform3fv(uniforms.uFloorEmissive, palette.insert);

  let arrowCount = 0;
  for (let i = 0; i < table.arrows.length; i++) {
    const intensity = game.attract ? attract.arrows[i] : table.arrows[i].lit / ARROW_LIT;
    if (intensity > 0.001 && arrowCount < MAX_ARROWS) {
      const a = table.arrows[i];
      const base = arrowCount++ * 3;
      activeArrowsData[base] = a.p[0];
      activeArrowsData[base + 1] = a.p[1];
      activeArrowsData[base + 2] = intensity;
    }
  }
  gl.uniform1i(uniforms.uArrowCount, arrowCount);
  if (arrowCount > 0) gl.uniform3fv(uniforms.uArrows, activeArrowsData.subarray(0, arrowCount * 3));
  const spotCount = game.attract ? attract.spotCount : 0;
  gl.uniform1i(uniforms.uSpotCount, spotCount);
  if (spotCount > 0) gl.uniform4fv(uniforms.uFloorSpots, attract.spots.subarray(0, spotCount * 4));

  const style = floorStyle === CONFORMAL_FLOOR && conformalSky === null ? CIRCUIT_FLOOR : floorStyle;
  const floorTextures = style === CONFORMAL_FLOOR ? fieldTextures.map(() => conformalSky) : fieldTextures;
  fieldMaterials.forEach((mat, i) => {
    mat.texture = floorTextures[i];
    mat.normalMap = style === CONFORMAL_FLOOR ? null : fieldNormalMaps[i];
  });
  gl.uniform1i(uniforms.uFloorStyle, style);
  gl.activeTexture(gl.TEXTURE2);
  gl.bindTexture(gl.TEXTURE_2D, floorTextures[0]);
  gl.activeTexture(gl.TEXTURE4);
  gl.bindTexture(gl.TEXTURE_2D, floorTextures[1]);
  gl.activeTexture(gl.TEXTURE5);
  gl.bindTexture(gl.TEXTURE_2D, floorTextures[2]);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, shadowMap);
  gl.activeTexture(gl.TEXTURE0);
  skyTime += dt;
  mirrorStrength = 0;

  const paletteIdx = effectivePalette >= 0 ? effectivePalette : clamp(3 - game.balls, 0, PALETTES.length - 1);
  const envInterval = IS_MOBILE ? 3 : 2;
  if (
    envFrameCount === 0
    || game.field !== lastEnvField
    || game.attract !== lastEnvAttract
    || paletteIdx !== lastEnvPaletteIdx
    || activeSkyStyle !== lastEnvSkyStyle
    || envFrameCount % envInterval === 0
  ) {
    drawEnvironment();
    lastEnvField = game.field;
    lastEnvAttract = game.attract;
    lastEnvPaletteIdx = paletteIdx;
    lastEnvSkyStyle = activeSkyStyle;
    gl.uniformMatrix4fv(uniforms.uProjection, false, projection);
  }
  envFrameCount++;

  mirrorStrength = strength;
  if (mirrorStrength > 0) {
    const mirror = multiply(board, scale(1, 1, -1),
      translate(c[0], c[1], 0), rotateX(game.tilt[1]), rotateY(-game.tilt[0]), translate(-c[0], -c[1], 0));
    drawMirror(camera, mirror, projection);
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, msaaFramebuffer);
  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  setView(camera, NO_CLIP);

  drawConfiguredSky(projection);

  drawScene();
  drawWorld();
  if (trailOn) drawTrail(projection);
  projectPopups(multiply(projection, multiply(camera, board)));
  if (secondaryField !== null && insetViewport?.width > 0 && insetViewport?.height > 0) {
    drawSecondaryView(
      secondaryField, insetViewport, trailOn,
      dt, camera, projection,
    );
  }
  resolveScene();

  gl.disable(gl.DEPTH_TEST);
  gl.bindVertexArray(null);
  if (bloomOn) drawBloom();
  drawComposite(bloomOn);

  const p = dev.escherParams ?? { enabled: false };

  if (p.enabled || floorStyle === CONFORMAL_FLOOR) {
    conformalSky = applyEscherGPU({
      angle: p.angle,
      arms: p.arms,
      strength: p.strength,
      repeat: p.repeat,
      frameScale: p.frameScale,
      pivot: [p.pivotX, p.pivotY],
      show: false
    });
  } else {
    conformalSky = null;
  }

  gl.enable(gl.DEPTH_TEST);
}

