#version 300 es
precision highp float;

const float EXPOSURE = 1.4; // shine briiight, likea diiamond

in vec2 vUv;

uniform sampler2D uScene;
uniform sampler2D uBloom0;
uniform sampler2D uBloom1;
uniform sampler2D uBloom2;
uniform sampler2D uBloom3;
uniform float uBloomStrength;

out vec4 fragColor;

void main() {
  vec3 bloom = texture(uBloom0, vUv).rgb + texture(uBloom1, vUv).rgb
             + texture(uBloom2, vUv).rgb + texture(uBloom3, vUv).rgb;
  vec3 scene = texture(uScene, vUv).rgb;
  scene = mix(scene, vec3(0.0), isnan(scene));
  bloom = mix(bloom, vec3(0.0), isnan(bloom));
  vec3 hdr = clamp(EXPOSURE * (scene + uBloomStrength * bloom), 0.0, 400.0);    // scale exposure intensity
  vec2 c = vUv - 0.5;
  fragColor = vec4(hdr / (1.0 + hdr) * (1.0 - 0.6 * dot(c, c)), 1.0); // reinhard scaling + vignette (darken edges)
}
