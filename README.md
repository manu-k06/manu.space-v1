# manu.space

A scroll-driven portfolio built with React, Vite, Lenis, WebGL and Canvas.

## Animation architecture

- `src/core/timeline.mjs` defines the section lengths and calculates camera positions.
  Work is the origin for project distances. One unit is 100svh on desktop and 72svh on small or touch screens.
  Navigation timing uses scene units, so the shorter mobile route keeps the same pacing.
  The four visual layers share a fixed viewport origin. Only their anchor
  sections occupy document space, including extra reading room for About. The opening flight uses its own normalized coordinate.
- `src/core/descent.mjs` handles the automatic pull into Work. Each scroll
  controller gets a fresh crossing state. Reversing through Work leaves
  scrolling free until the camera returns below the rearm point.
- `src/core/cinema.mjs` maps the last part of the flight to the lead
  poster and gallery camera. Only the lead moves independently. The
  remaining posters share a camera so reversing restores their depth.
- `src/core/scroll.js` owns the animation frame and Lenis instance. Geometry
  is measured on resize or invalidation. Scene subscribers update first,
  then painters submit the current camera to the renderers.
- `src/pages/Projects.jsx` coordinates the three projects. Each component
  owns its visuals and releases its worker or subscriptions on unmount.
- `src/core/assets.js` handles ordered image decoding. `src/opening.js`
  handles initial readiness and the loading screen. It locks the document
  and disables interaction until the wordmark finishes landing. Direct
  section links and reduced motion skip the opening.

Use `onScene` for scroll-driven changes and `onPaint` for continuous motion.
Return true from a painter only while it needs another frame. Call
`wakeScenes()` after an asynchronous update that affects a stationary scene.
Keep CSS variable ownership local to one scene when using `sceneVariables`.

## Scroll pacing

The desktop route spans 24.3 viewport heights. Work starts at 7.5, About
at 21.3 and Contact at 24.3. Short screens add only the space needed to read
the full introduction. The automatic pull takes 6.5 seconds from the
capture point.

Change physical distances in `src/core/timeline.mjs`. The `pace` function
varies the speed within each shot while preserving both endpoints. Keep
asset preparation tied to physical distance so easing changes do not delay
downloads. The profile build takes its anchor positions from the timeline.

## Local Development

1. Install dependencies:
```bash
npm install
```

2. Start the local Vite development server:
```bash
npm run dev
```
Then navigate to `http://localhost:5173`.

3. Build for production:
```bash
npm run build
```
The output will be placed in `dist/`.

## Regression checks

Run `npm test` to check camera timing, gravity capture, reverse scrolling,
small screens, reduced motion and scene boundaries. When editing timing,
compare the visual result against the existing reference positions before
updating the tests or the benchmark route.

## Opening sequence

The wordmark and progress bar are in `index.html`. The loader stylesheet and
`src/boot.js` load separately from the app. Vite adds a production
module preload hint so the browser can fetch the app while the loader
paints. Direct links and reduced motion skip the loader.

The progress bar follows readiness events. The phone benchmark measures
main-thread animation callbacks. Use a device trace to check presentation
times when the main thread is busy.

The opening waits for Inter, lens initialization and a frame with both sky
and plasma textures. Phones that preload artwork also wait for the scene
packs. Eligible desktops and full-detail phones initialize Earth here to
avoid creating another WebGL context during the cloud pass. After five
consecutive frame intervals of 20 ms or less the reveal begins. The timeout
is 20 seconds with artwork preloading and 3.5 seconds otherwise.

Standard phones use the desktop 4096-pixel-wide textures, 16,000 particles
and a 750,000-pixel flight budget. Data Saver and devices reporting at most
4 GB of memory retain the smaller mobile assets. Sustained missed frames
can lower the drawing resolution. After a cooldown, 120 steady frames let
the renderer step back up without reloading textures.

Run `npm run profile -- --opening` to measure loading, the transition and the
following second separately in the default browser. Keep the tab visible
until the local process exits. The benchmark measures animation callbacks.
The bundled Inter variable font ships with its [SIL license](public/fonts/Inter-OFL.txt).

## Local frame pacing test

Run `npm run profile` with your preferred browser set as the desktop default.
Keep the new tab in the foreground at a fixed size while the scripted scroll
runs. The separate production build uses port 4174 on loopback and sends
scene summaries only to that local process. The server closes when finished.

Use `npm run profile -- --cinema` to isolate the black hole and CineForge.
It runs three descents with two reverse scrolls. Each handoffError reports
the distance from the Work anchor in CSS pixels.

For the phone benchmark, append `&full=1&films=1` to the generated link.
It measures the entrance, six poster selections and the exit into Bone Runner.
The report includes the selection timestamps in milliseconds from navigation
start so a device trace can distinguish a stationary scene from an active fade.

Use `npm run profile -- --forest` for the CineForge shutter, forest reveal
and Bone Runner landing. The first pass includes the initial scene paint.
Two reverse and forward passes exercise the same scroll range.

Use `npm run profile -- --gallery` to start at the forest and measure
the pixel wave and wallpaper pullback separately over three passes.
The mosaics count reports worker frames during each phase.

Compare runs at the same viewport and pixel ratio. FPS measures animation
frame callbacks, and slowPct counts intervals above 25 ms. js95 and jsMax
measure the shared scroll update in milliseconds. drawHz measures WebGL
submissions, not GPU presentation. The final pass reverses through the projects and back to the hero.
The test uses programmatic scrolling and the real automatic descent. It does
not measure input latency from a physical wheel or trackpad.

Use `npm run profile -- --orbit` for two passes from the PixelForge pullback
through sunrise, India, Kerala and the reverse scroll.
The earth count records completed worker draws. The sky is reused during
the first part of the pullback while the individual gallery tiles move.

Earth day, night and cloud textures are adapted from
[Solar System Scope](https://www.solarsystemscope.com/textures/) under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
See [texture credits](public/earth/credits.txt) for processing details.

The worker first draws the global textures. It then loads regional NASA
Blue Marble terrain and Black Marble lights in parallel, uploads one at a
time and fades them in over 500 ms. Their geographic bounds in
`earth.frag` match the EPSG:4326 crops in the texture credits. The mobile
variants under `src/assets/orbit` load separately from the opening packs.

The final approach uses [NASA Black Marble 2016](https://science.nasa.gov/earth/earth-observatory/earth-at-night/maps/)
from NASA GIBS. The locator and shader share the same scroll path in
`src/core/timeline.mjs`. The profile route checks the marker at the center of the
screen before the introduction appears, continues to Contact, then scrubs back to orbit.

### Mobile checks

Open `/?fps` to show the animation callback rate and longest interval in
each one-second window. Values stay on the device. The meter cannot measure
GPU presentation. Use the plain URL to run without the diagnostic loop.

The visible scene covers the large viewport while scroll distances use the
small viewport. Check the approach with the address bar open and collapsed,
then rotate the device during a project. The same shot should remain visible.

For phones that cannot start the WebGL flight, `/?lite=1` selects a smaller
software disk and layered sky without starting the lens worker or video.
Add `&fps=1` to show frame timing. The normal route uses the same fallback
on mobile if the worker fails for 7 seconds or the sky texture takes over 20 seconds.

### Kerala close-up

The Earth worker loads a local Sentinel-2 mosaic after the regional maps.
The mobile version is a separate Vite asset, outside the opening packs.
The local map and NASA imagery have independent failure paths. Until the
local upload succeeds the camera uses the original Black Marble framing.

The shader maps the 0.87° by 0.58° image around the same point as the
locator. See [texture credits](public/earth/credits.txt) for scene IDs,
geographic bounds and processing. The twilight grade combines daytime
reflectance with regional night radiance. It represents an artistic view.

Run `npm run profile -- --orbit` to check the descent, the stationary
locator, the About pan and reverse motion. Check direct `/#about` loads
and block the periyar WebP to exercise the wider fallback framing.
