# Pinball

A 3D neon pinball table in WebGL 2, built for CS 412.

**Play:** https://andrew-crowe-ok.github.io/graphics-final-project/

## Code layout

The application is organized as native JavaScript modules with standalone GLSL shader files; no build step is required. See [docs/architecture.md](docs/architecture.md) for the module map, responsibilities, dependency rules, startup flow, and shader workflow.

To run locally, serve this directory over HTTP (ES modules and shader fetches do not work from `file://`), then open the local address in a WebGL 2-capable browser.

Physics is 2D circle/segment collision with substepping; flippers transfer their surface velocity on contact. The table is three stacked playfields joined by gated flipper pairs, with combo multiplier scoring, multiball, table tilt, and desktop or mobile touch controls.

## Graphics

Each frame renders through these stages:

1. **Shadow map**: depth from the key light through an orthographic projection, sampled with hardware depth compare.
2. **Reflections**: a dynamic environment cubemap (paired with ray-plane floor reflections on the balls) and a planar mirror pass for the playfields.
3. **Scene**: Blinn-Phong with two point lights into a multisampled RGBA16F target (with RGBA8 fallback). Neon playfield textures act as emission maps with attract-mode lighting and a beat-synced background grid, flippers are hierarchical transforms around their pivots, balls leave ribbon trails, and a picture-in-picture inset tracks balls on another playfield during multiball.
4. **Bloom & composite**: bright-pass threshold, separable Gaussian blur at four mip levels, Reinhard tone mapping, and vignette, followed by a conformal (Escher) feedback pass used for the sky and conformal floor mode.

The camera cycles through Table, Corner, and Ball Cam presets with mouse orbit and zoom. The material palette and UI theme blend toward a new scheme each time a ball drains, or can be set manually in Options.
