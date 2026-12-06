#version 300 es
precision highp float;

const int NO_MAPPING = 0, EMISSION_MAPPING = 1, FLOOR_MAPPING = 2;
const int CIRCUIT_FLOOR = 0, CONFORMAL_FLOOR = 1;
const int MAX_ARROWS = 32;
const int MAX_FLOOR_SPOTS = 8;
const float ARROW_FLASH = 8.0f, ARROW_HALO = 0.6f;
const float SPOT_FLASH = 2.6f, SPOT_HALO = 0.14f;
const float CONFORMAL_GAIN = 0.8f;
const float Ka = 1.6f;
const float Kd = 0.6f;
const float FOG_START = 22.0f, FOG_DENSITY = 0.02f;

in vec3 vPosition;
in vec3 vNormal;
in vec3 vTangent;
in vec3 vBitangent;
in vec2 vTexCoord;
in vec3 vShadowCoord;

uniform vec3 uLightDir[2];
uniform vec3 uLightColor[2];
uniform vec3 uUp;
uniform vec3 uFogColor;
uniform vec3 uBoardOrigin;
uniform vec3 uBoardX;
uniform vec3 uBoardY;
uniform vec3 uFloorNormal;
uniform vec4 uFloorRects[3];
uniform vec4 uClipPlane;
uniform vec2 uScreenSize;
uniform vec3 uFloorEmissive;
uniform vec4 uFloorRect;
uniform vec3 uArrows[MAX_ARROWS];
uniform int uArrowCount;
uniform vec4 uFloorSpots[MAX_FLOOR_SPOTS];
uniform int uSpotCount;
uniform float uFloorBase;
uniform float uAmbientScale;
uniform vec3 uGridEffect;
uniform mat3 uView;

uniform vec3 uColor;
uniform vec3 uEmissive;
uniform vec3 uTopEmissive;
uniform float uKs;
uniform float uShininess;
uniform float uReflectivity;
uniform float uMirror;
uniform float uShade;

uniform sampler2D uTexture;
uniform sampler2D uNormalMap;
uniform bool uNormalMapping;
uniform sampler2D uFloorTex0;
uniform sampler2D uFloorTex1;
uniform sampler2D uFloorTex2;
uniform sampler2D uReflection;
uniform samplerCube uEnvironment;
uniform highp sampler2DShadow uShadowMap;
uniform int uMapping;
uniform int uFloorStyle;

out vec4 fragColor;

vec3 safeNorm(vec3 v) {
  float l = length(v);
  return l > 1e-5f ? v / l : vec3(0.0f, 0.0f, 1.0f);
}

vec3 perturbedNormal(vec3 N) {
  float tLen = length(vTangent);
  float bLen = length(vBitangent);
  if(!uNormalMapping || tLen < 1e-4f || bLen < 1e-4f)
    return N;
  mat3 TBN = mat3(vTangent / tLen, vBitangent / bLen, N);
  vec3 tangentNormal = texture(uNormalMap, vTexCoord).rgb * 2.0f - 1.0f;
  return normalize(TBN * tangentNormal);
}

vec3 calculateLight(int i, vec3 N, vec3 V, vec3 color) {
  vec3 L = normalize(uLightDir[i]);
  vec3 halfVec = L + V;
  float hLen = length(halfVec);
  vec3 H = hLen > 1e-4f ? halfVec / hLen : N;
  float diff = max(dot(N, L), 0.0f);
  float spec = diff > 0.0f ? pow(max(dot(N, H), 0.0f), uShininess) : 0.0f;
  return uLightColor[i] * (Kd * diff * color + uKs * spec);
}

float schlick(float F0, vec3 N, vec3 V) {
  return F0 + (1.0f - F0) * pow(1.0f - max(dot(N, V), 0.0f), 5.0f);
}

float arrowGlowAt(vec2 p) {
  float glow = 0.0f;
  for(int i = 0; i < MAX_ARROWS; i++) {
    if(i >= uArrowCount)
      break;
    vec2 d = p - uArrows[i].xy;
    float d2 = dot(d, d);
    if(d2 < 1.0f)
      glow += uArrows[i].z * (1.0f - smoothstep(0.8f, 1.0f, sqrt(d2)));
  }
  return glow;
}

float spotGlowAt(vec2 p) {
  float glow = 0.0f;
  for(int i = 0; i < MAX_FLOOR_SPOTS; i++) {
    if(i >= uSpotCount)
      break;
    float radius = uFloorSpots[i].w;
    vec2 d = p - uFloorSpots[i].xy;
    float d2 = dot(d, d);
    if(d2 < radius * radius)
      glow += uFloorSpots[i].z * (1.0f - smoothstep(radius * 0.82f, radius, sqrt(d2)));
  }
  return glow;
}

vec2 floorUv(vec2 uv, vec4 rect) {
  if(uFloorStyle == CIRCUIT_FLOOR)
    return uv;
  vec2 size = rect.zw - rect.xy;
  return 0.5f + (uv - 0.5f) * vec2(size.x / size.y * uScreenSize.y / uScreenSize.x, 1.0f);
}

vec3 floorEmission(vec3 texel) {
  if(uFloorStyle == CONFORMAL_FLOOR)
    return CONFORMAL_GAIN * texel;
  return uFloorEmissive * texel;
}

vec3 litFloorEmission(vec3 texel, vec2 p, vec3 haloColor) {
  vec3 emission = floorEmission(texel);
  float arrowGlow = arrowGlowAt(p);
  float spotGlow = spotGlowAt(p);
  return emission * (uFloorBase + ARROW_FLASH * arrowGlow + SPOT_FLASH * spotGlow) + (ARROW_HALO * arrowGlow + SPOT_HALO * spotGlow) * haloColor;
}

vec3 sampleField(int idx, vec2 uv, vec2 p, float lod) {
  vec3 texel = idx == 0 ? textureLod(uFloorTex0, uv, lod).rgb : idx == 1 ? textureLod(uFloorTex1, uv, lod).rgb : textureLod(uFloorTex2, uv, lod).rgb;
  return litFloorEmission(texel, p, uFloorEmissive);
}

vec3 playfield(vec3 R) {
  vec3 n = uFloorNormal;
  float denom = dot(R, n);
  if(denom >= -1e-4f)
    return vec3(0.01f);
  float t = dot(uBoardOrigin - vPosition, n) / denom;
  if(t <= 0.0f)
    return vec3(0.01f);
  // ray-plane intersection (only for the floor)
  vec3 h = vPosition + t * R - uBoardOrigin;
  vec2 p = vec2(dot(h, uBoardX), dot(h, uBoardY));
  float lod = log2(1.0f + t * 0.2f);
  float rd = FOG_DENSITY * max(t - FOG_START * 0.5f, 0.0f); // falloff fog density
  float atten = exp(-rd * rd);  // fog attenuation
  for(int i = 0; i < 3; i++) {
    vec4 r = uFloorRects[i];
    if(all(greaterThanEqual(p, r.xy)) && all(lessThanEqual(p, r.zw))) {
      vec2 uv = (p - r.xy) / (r.zw - r.xy);
      return mix(uFogColor, sampleField(i, floorUv(uv, r), p, lod), atten);
    }
  }
  return vec3(0.01f);
}

vec3 environment(vec3 R) {
  // special case of the floor: ray-plane intersection 
  float h = dot(R, uFloorNormal);
  vec3 scene = texture(uEnvironment, transpose(uView) * R).rgb;
  if(h > 0.0f)
    return scene;
  return mix(scene, playfield(R), smoothstep(0.0f, 0.25f, -h));
}

vec3 reflection(vec2 uv) {
  vec2 h = 1.0f / vec2(textureSize(uReflection, 0));
  return 0.25f * (texture(uReflection, uv + h).rgb + texture(uReflection, uv - h).rgb + texture(uReflection, uv + vec2(h.x, -h.y)).rgb + texture(uReflection, uv - vec2(h.x, -h.y)).rgb);
}

// Steady dim grid in attract mode, beat-synced sweep during play.
float gridEmissionMod(vec2 uv) {
  float beatPhase = uGridEffect.x;
  float play = uGridEffect.y;
  float energy = uGridEffect.z;

  float kick = exp(-beatPhase * 4.5f);
  float offBeat = exp(-fract(beatPhase + 0.5f) * 6.0f);
  float sweepWave = 0.5f + 0.5f * sin(uv.y * 0.5f - beatPhase * 6.2831853f);
  float playMod = (0.65f + 0.3f * energy) + (2.1f + 1.5f * energy) * kick * (0.4f + 0.6f * sweepWave) + (0.95f + 0.85f * energy) * offBeat * sweepWave;

  return mix(0.45f, playMod, play);
}

void main() {
  if(dot(uClipPlane, vec4(vPosition, 1.0f)) < 0.0f)
    discard;
  vec3 N = perturbedNormal(safeNorm(vNormal));
  vec3 V = safeNorm(-vPosition);
  float depthTest = texture(uShadowMap, vShadowCoord);
  bool inShadowMap = all(greaterThan(vShadowCoord, vec3(0.0f))) && all(lessThan(vShadowCoord, vec3(1.0f)));
  float shadow = inShadowMap ? smoothstep(0.3f, 0.7f, depthTest) : 1.0f;

  vec3 result = Ka * uAmbientScale * uFogColor * uColor;
  result += shadow * calculateLight(0, N, V, uColor);
  result += calculateLight(1, N, V, uColor);

  if(uReflectivity > 0.0f)
    // schlick!
    result += schlick(uReflectivity, N, V) * environment(reflect(-V, N));

  vec3 emission = uEmissive;
  if(uMapping != NO_MAPPING) {
    vec2 uv = uMapping == FLOOR_MAPPING ? floorUv(vTexCoord, uFloorRect) : vTexCoord;
    vec3 texel = texture(uTexture, uv).rgb;
    if(uMapping == EMISSION_MAPPING) {
      emission = uEmissive * texel * gridEmissionMod(uv);
    } else {
      emission = litFloorEmission(texel, mix(uFloorRect.xy, uFloorRect.zw, vTexCoord), uEmissive);
    }
  }
  result += emission + uTopEmissive * smoothstep(0.7f, 0.9f, dot(N, uUp));

  result *= mix(1.0f - uShade, 1.0f, shadow);
  float d = FOG_DENSITY * max(length(vPosition) - FOG_START, 0.0f);
  vec3 mirror = uMirror > 0.0f ? schlick(uMirror, N, V) * reflection(gl_FragCoord.xy / uScreenSize) : vec3(0.0f);
  vec3 outColor = mix(uFogColor, result, exp(-d * d)) + mirror;
  outColor = mix(outColor, vec3(0.0f), isnan(outColor));
  fragColor = vec4(clamp(outColor, 0.0f, 200.0f), 1.0f);
}
