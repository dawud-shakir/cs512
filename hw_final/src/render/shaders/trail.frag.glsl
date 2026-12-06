#version 300 es
precision highp float;

in vec2 vTexCoord;

uniform vec3 uColor;

out vec4 fragColor;

void main() {
  float fade = 1.0f - vTexCoord.x; // fade older positions (from top of the trail to bottom)
  float core = 1.0f - vTexCoord.y * vTexCoord.y; // make center bright, fade towards edges ("vignette")
  fragColor = vec4(uColor * core * fade * fade, 1.0f);  // fade^2 -> fades faster than linear
}
