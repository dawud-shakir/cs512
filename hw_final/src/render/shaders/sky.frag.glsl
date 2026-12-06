#version 300 es
precision highp float;

const float STAR_BRIGHTNESS = 4.0;
const float CEILING_HEIGHT = 12.0, CEILING_CELL = 4.0, CEILING_GLOW = 0.6, HORIZON_GLOW = 1.5;
const float CEILING_SPAN = 32.0, CONFORMAL_GAIN = 0.8;
const int SKY_GRID = 0, SKY_2D = 1, SKY_3D = 2;

in vec3 vDirection;
in vec3 vOrigin;

uniform vec3 uFogColor;
uniform vec3 uSkyColor;
uniform vec3 uGridColor;
uniform float uTime;
uniform float uStarScale;
uniform sampler2D uConformalSky;
uniform int uSkyStyle;

out vec4 fragColor;

vec3 ceilingColor(vec3 d) {
  if (uSkyStyle == SKY_2D) {
    vec2 uv = 0.5 + 0.5 * d.xy / (1.0 + max(d.z, 0.0));
    float domeMask = smoothstep(-0.08, 0.22, d.z);
    return CONFORMAL_GAIN * texture(uConformalSky, uv).rgb * domeMask;
  }

  float t = (CEILING_HEIGHT - vOrigin.z) / max(d.z, 0.001);
  vec2 hit = vOrigin.xy + d.xy * t;
  float mask = smoothstep(0.0, 0.25, d.z) * smoothstep(0.0, 4.0, CEILING_HEIGHT - vOrigin.z);

  if (uSkyStyle == SKY_3D) {
    vec2 uv = abs(mod(hit / CEILING_SPAN, 2.0) - 1.0);
    float horizonFade = smoothstep(0.08, 0.35, d.z);
    return CONFORMAL_GAIN * texture(uConformalSky, uv).rgb * mask * horizonFade;
  }

  vec2 p = hit / CEILING_CELL;
  vec2 a = abs(fract(p + 0.5) - 0.5) / fwidth(p);
  return CEILING_GLOW * uGridColor * (1.0 - min(min(a.x, a.y), 1.0)) * mask;
}

float stars(vec3 d) {
  vec3 p = d * uStarScale;
  vec3 cell = floor(p);
  float h = fract(sin(dot(cell, vec3(127.1, 311.7, 74.7))) * 43758.5453);
  float r = length(p - cell - 0.5);
  float twinkle = 0.7 + 0.3 * sin(uTime * 3.0 + h * 100.0);
  return step(0.985, h) * smoothstep(0.0, 0.3, d.z) * smoothstep(0.3, 0.0, r) * twinkle;
}

void main() {
  float dLen = length(vDirection);
  vec3 d = dLen > 1e-5 ? vDirection / dLen : vec3(0.0, 0.0, 1.0);
  vec3 color = mix(uFogColor, uSkyColor, smoothstep(0.0, 0.5, d.z));
  color += HORIZON_GLOW * uFogColor * exp(-8.0 * abs(d.z));
  color += ceilingColor(d);
  fragColor = vec4(clamp(color + STAR_BRIGHTNESS * vec3(stars(d)), vec3(0.0), vec3(40.0)), 1.0);
}
