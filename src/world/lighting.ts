import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { IN } from '../units';
import { MAT } from './materials';

export type Quality = 'low' | 'medium' | 'high' | 'ultra';
/** Fixtures switched from the menu: the wall sconces, the ceiling track lights, the under-shelf LED strips and the
 *  soffit can lights. */
export type LightGroup = 'sconces' | 'track' | 'shelf' | 'cans';

const { degToRad, smoothstep, lerp } = THREE.MathUtils;

/** Plan point (inches) the room is captured from for reflections and bounce light: open floor between kitchen and dining. */
const CAPTURE = { X: 125, Y: 105, Z: 58 };
/** Environment strengths: the generic studio stand-in, the captured room, and the bounce used while capturing. */
const STUDIO_ENV = 0.6;
const ROOM_ENV = 1.0;
/** How much of the previous capture feeds the next one: wall albedo is already in the captured colours. */
const CAPTURE_BOUNCE = 0.85;
/** Sky strength while capturing, relative to how it is displayed through the windows. */
const CAPTURE_SKY = 10;
/** Unshadowed hemisphere fill, and the shadowed overhead skylight (folded into the fill when shadows are off). */
const FILL = 0.4;
const SKYLIGHT = 0.7;
/**
 * The track lights' share carried by the shadowed overhead light. The ten heads all aim straight down from the
 * ceiling, so their shadows under tables, the island and chairs look like those of one soft overhead light.
 * Spotlights can't each have a shadow here (WebGL limits a shader to 16 textures), so this light casts them,
 * and the spots keep the pools and wall scallops.
 */
const TRACK_OVERHEAD = 0.9;
/**
 * Track spot strength: lower while the overhead light carries part of their light, full on Ultra, where each
 * head casts its own shadow instead. That needs about 22 textures per shader, so Ultra only does it where the
 * GPU allows at least 24 (the WebGL minimum is 16).
 */
const TRACK_SPOT = 6;
const TRACK_SPOT_FULL = 10;
const TRACK_SHADOW_TEXTURES = 24;
const SKY_COLOR = new THREE.Color(0xf2f5ff);
const TRACK_COLOR = new THREE.Color(0xffe6c8);
/** Sun strength with shadows, and without them (low quality), where it would otherwise light the room as if it had no walls. */
const SUN = 4;
const SUN_UNSHADOWED = 1.2;
/** Exposure in full daylight and at night (the eye adapts to the dark room). */
const EXPOSURE_DAY = 1.65;
const EXPOSURE_NIGHT = 3.2;
/** Night exposure with the track lights on: the room is well lit, so the eye opens up less. */
const EXPOSURE_NIGHT_LIT = 2.0;
/** Share of the daytime fill left at night: moonlight, or (on low quality, which has no lamp lights) lamplight. */
const NIGHT_FILL = 0.06;
const NIGHT_FILL_LOW = 0.3;
/**
 * Outdoor surfaces. The environment map is captured inside the room, so at night it holds lamplight that
 * would light the yard: these get its share scaled down with the daylight. They hold the map themselves,
 * because three ignores a material's envMapIntensity when the map comes from scene.environment.
 */
const OUTDOOR = [MAT.ground, MAT.foliage, MAT.bark, MAT.fur];
const OUTDOOR_COLORS = OUTDOOR.map((m) => m.color.clone());
/**
 * How dark the yard's surfaces get at night while the overhead light carries the track lights. That light
 * reaches outdoors too (three.js lights can't skip objects), so the outdoor surfaces darken with nightfall
 * instead, which keeps the yard about as dark as moonlight alone would leave it.
 */
const YARD_AT_NIGHT = 0.03;
/** Height (inches) the overhead skylight's shadows start from: just under the lowest ceiling point (~119"). */
const SKY_TOP = 116;
/** Room centre in world metres, which the sun's shadow camera is aimed at. */
const CENTER = new THREE.Vector3(171 * IN, 0, -95 * IN);

/**
 * The sun path is worked out for a mid-northern latitude at an equinox, so the sun rises due east at
 * 6:00, is highest (45°) in the south at noon, and sets due west at 18:00.
 */
const LATITUDE = 45;
const DECLINATION = 0;

/** Sun altitude and azimuth (degrees; azimuth east of true north) at a local solar time in hours. */
export function sunPosition(hours: number) {
  const lat = degToRad(LATITUDE);
  const dec = degToRad(DECLINATION);
  const h = degToRad(15 * (hours - 12));
  const alt = Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(h));
  const az = Math.atan2(-Math.cos(dec) * Math.sin(h), Math.sin(dec) * Math.cos(lat) - Math.cos(dec) * Math.sin(lat) * Math.cos(h));
  return { altitude: THREE.MathUtils.radToDeg(alt), azimuth: (THREE.MathUtils.radToDeg(az) + 360) % 360 };
}

/**
 * Unit vector toward the sun in world space. The plan is rotated against the compass (see plan.ts): true
 * north is plan +X (world +x) and true east is plan -Y (world +z).
 */
function sunVector(altitude: number, azimuth: number) {
  const alt = degToRad(altitude);
  const az = degToRad(azimuth);
  return new THREE.Vector3(Math.cos(alt) * Math.cos(az), Math.sin(alt), Math.cos(alt) * Math.sin(az));
}

/** Sky gradients, zenith to below the horizon (stops at 0, 0.42, 0.5 = horizon, 1). */
const SKY_DAY = ['#5f8fc9', '#a9c8e6', '#dde8ef', '#c9d2c4'];
const SKY_LOW_SUN = ['#3e5488', '#b99aa8', '#ffc48a', '#9c8f7e'];
const SKY_NIGHT = ['#02040b', '#070c1c', '#141c33', '#07090d'];
const STOPS = [0, 0.42, 0.5, 1];

function mixStops(a: string[], b: string[], t: number) {
  return a.map((c, i) => new THREE.Color(c).lerp(new THREE.Color(b[i]), t).getStyle());
}

/** Vertical sky gradient as an equirectangular background. */
function skyTexture(stops: string[]) {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 256;
  const g = c.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, 0, 256);
  stops.forEach((col, i) => grad.addColorStop(STOPS[i], col));
  g.fillStyle = grad;
  g.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export interface Lighting {
  sun: THREE.DirectionalLight;
  /** Shadows are static until asked: call this whenever something that casts them moves or changes. */
  invalidateShadows(): void;
  /** Re-capture the room into the environment map (reflections, bounce light). Call after colours or light change. */
  captureEnvironment(): void;
  /**
   * Compile every shader the scene needs, for the screen and for the environment capture. Where the browser
   * compiles in the background (KHR_parallel_shader_compile) this resolves once they're ready, so rendering
   * afterwards doesn't freeze while they compile. Switching lights or the quality changes which shaders are needed.
   */
  compile(camera: THREE.Camera, onProgress?: (fraction: number) => void): Promise<void>;
  /**
   * Add a switched group of fixtures: their lights, and the materials that glow while they are on. The
   * lights are lit when the group is on and the quality isn't low.
   */
  addSwitchedLights(group: LightGroup, lights: THREE.Object3D[], glow: THREE.MeshStandardMaterial | THREE.MeshStandardMaterial[]): void;
  /** Switch a group on or off. Returns false if nothing changed. */
  setLightsOn(group: LightGroup, on: boolean): boolean;
  setQuality(q: Quality): void;
  /** Move the sun to a local solar time (hours, 0–24). Returns false if nothing changed. */
  setTimeOfDay(hours: number): boolean;
}

export function setupLighting(
  renderer: THREE.WebGLRenderer, scene: THREE.Scene, quality: Quality, hours: number, on: Record<LightGroup, boolean>,
): Lighting {
  RectAreaLightUniformsLib.init(); // lookup tables the under-shelf strips' area lights need
  // Neutral keeps base colours true (it was made for product shots), which matters when choosing finishes;
  // ACES shifted the warm woods toward orange.
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;

  // Sky/floor fill for what the captured environment cannot see (e.g. inside closed cabinets).
  const fill = new THREE.HemisphereLight(0xe8f0ff, 0xb59a78, FILL);
  scene.add(fill);

  // Soft light straight down, shadowed: a cheap stand-in for ambient occlusion that darkens the floor
  // and counters under tables, shelves, the island and the toe kicks. Its shadow camera starts just
  // below the lowest point of the sloped ceiling, so the ceiling and roof don't block it.
  const sky = new THREE.DirectionalLight(0xf2f5ff, SKYLIGHT);
  sky.name = 'skylight';
  sky.position.set(CENTER.x, SKY_TOP * IN, CENTER.z);
  sky.target.position.set(CENTER.x, 0, CENTER.z);
  scene.add(sky, sky.target);
  sky.castShadow = true;
  const kc = sky.shadow.camera;
  kc.left = kc.bottom = -6.5;
  kc.right = kc.top = 6.5;
  kc.near = 0;
  kc.far = SKY_TOP * IN + 0.5;
  kc.updateProjectionMatrix();
  sky.shadow.bias = -0.0005;
  sky.shadow.normalBias = 0.02;
  sky.shadow.radius = 8;

  const sun = new THREE.DirectionalLight(0xfff0dc, SUN);
  sun.target.position.copy(CENTER);
  scene.add(sun, sun.target);
  sun.castShadow = true;
  const sc = sun.shadow.camera;
  sc.left = sc.bottom = -6.5;
  sc.right = sc.top = 6.5;
  sc.near = 4;
  sc.far = 24;
  sc.updateProjectionMatrix();
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.012;
  sun.shadow.radius = 2.5;

  const pmrem = new THREE.PMREMGenerator(renderer);
  // Until the room is captured, a generic studio environment stands in.
  const studioRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
  let envRT = studioRT;
  scene.environment = envRT.texture;
  scene.environmentIntensity = STUDIO_ENV;

  const cubeRT = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType });
  const cubeCam = new THREE.CubeCamera(0.05, 60, cubeRT);
  cubeCam.position.set(CAPTURE.X * IN, CAPTURE.Z * IN, -CAPTURE.Y * IN);
  scene.add(cubeCam);

  /** Each group's lights, and its glowing materials with their emissive intensity while on. */
  const groups: Record<LightGroup, { lights: THREE.Object3D[]; glow: [THREE.MeshStandardMaterial, number][]; on: boolean }> = {
    sconces: { lights: [], glow: [], on: on.sconces },
    track: { lights: [], glow: [], on: on.track },
    shelf: { lights: [], glow: [], on: on.shelf },
    cans: { lights: [], glow: [], on: on.cans },
  };
  let current = quality;
  let time = NaN;

  /** Set every light from the time of day and the quality level. */
  function apply() {
    const shadows = current !== 'low';
    const { altitude: a, azimuth } = sunPosition(time);
    const sunUp = smoothstep(a, -0.5, 10); // the sun fades as it nears the horizon, and is gone below it
    const daylight = smoothstep(a, -12, 10); // sky light lasts through twilight
    const lowSun = 1 - smoothstep(a, 2, 25); // warmer light, and a golden horizon, while the sun is low

    // Keep the shadow camera above the horizon even at night, when the sun is off anyway.
    sun.position.copy(CENTER).addScaledVector(sunVector(Math.max(a, 2), azimuth), 14);
    sun.intensity = (shadows ? SUN : SUN_UNSHADOWED) * sunUp;
    sun.color.set(0xfff0dc).lerp(new THREE.Color(0xffa45c), lowSun);

    sky.visible = shadows;
    // On Ultra (where the GPU allows) each track head casts its own shadow, so none of their light goes overhead.
    const trackShadows = current === 'ultra' && renderer.capabilities.maxTextures >= TRACK_SHADOW_TEXTURES;
    for (const l of groups.track.lights) {
      if (!(l as THREE.SpotLight).isSpotLight) continue;
      (l as THREE.SpotLight).castShadow = trackShadows;
      (l as THREE.SpotLight).intensity = trackShadows ? TRACK_SPOT_FULL : TRACK_SPOT;
    }
    const skyPart = SKYLIGHT * daylight;
    const trackPart = groups.track.on && !trackShadows ? TRACK_OVERHEAD : 0;
    sky.intensity = skyPart + trackPart;
    sky.color.copy(SKY_COLOR).lerp(TRACK_COLOR, skyPart + trackPart > 0 ? trackPart / (skyPart + trackPart) : 0);
    const yard = shadows && trackPart > 0 ? lerp(YARD_AT_NIGHT, 1, daylight) : 1;
    OUTDOOR.forEach((m, i) => m.color.copy(OUTDOOR_COLORS[i]).multiplyScalar(yard));
    fill.intensity = (shadows ? FILL : FILL + SKYLIGHT) * lerp(shadows ? NIGHT_FILL : NIGHT_FILL_LOW, 1, daylight);
    fill.color.set(0x7f8fb8).lerp(new THREE.Color(0xe8f0ff), daylight);
    for (const g of Object.values(groups)) {
      for (const l of g.lights) l.visible = shadows && g.on;
      for (const [m, lit] of g.glow) m.emissiveIntensity = g.on ? lit : 0;
    }

    for (const m of OUTDOOR) m.envMapIntensity = ROOM_ENV * lerp(0.02, 1, daylight);
    renderer.toneMappingExposure = lerp(shadows && groups.track.on ? EXPOSURE_NIGHT_LIT : EXPOSURE_NIGHT, EXPOSURE_DAY, daylight);
    const stops = a >= 0 ? mixStops(SKY_LOW_SUN, SKY_DAY, smoothstep(a, 0, 18)) : mixStops(SKY_NIGHT, SKY_LOW_SUN, smoothstep(a, -12, 0));
    // A new texture each time: three caches the cube map it converts an equirect background into, per texture.
    (scene.background as THREE.Texture | null)?.dispose();
    scene.background = skyTexture(stops);
    renderer.shadowMap.needsUpdate = true;
  }

  const lighting: Lighting = {
    sun,
    addSwitchedLights(group, list, glow) {
      const g = groups[group];
      for (const l of list) {
        scene.add(l);
        g.lights.push(l);
      }
      for (const m of [glow].flat()) g.glow.push([m, m.emissiveIntensity]);
      apply();
    },
    setLightsOn(group, isOn) {
      const g = groups[group];
      if (isOn === g.on) return false;
      g.on = isOn;
      apply();
      return true;
    },
    invalidateShadows() {
      renderer.shadowMap.needsUpdate = true;
    },
    captureEnvironment() {
      // Daylight indoors comes mostly through the windows, and white walls bounce it around: so while
      // capturing, the sky stands in at its real (much brighter) strength, and the capture is repeated
      // so the second pass picks up light the first one bounced off the walls.
      // Every capture starts from the studio stand-in, so capturing again gives the same result.
      const bg = scene.backgroundIntensity;
      scene.backgroundIntensity = CAPTURE_SKY;
      renderer.shadowMap.needsUpdate = true;
      let src = studioRT;
      for (let pass = 0; pass < 2; pass++) {
        scene.environment = src.texture;
        scene.environmentIntensity = pass === 0 ? STUDIO_ENV * 0.5 : CAPTURE_BOUNCE;
        cubeCam.update(renderer, scene);
        const next = pmrem.fromCubemap(cubeRT.texture);
        if (src !== studioRT) src.dispose();
        src = next;
      }
      if (envRT !== studioRT) envRT.dispose();
      envRT = src;
      scene.environment = envRT.texture;
      for (const m of OUTDOOR) m.envMap = envRT.texture;
      scene.backgroundIntensity = bg;
      scene.environmentIntensity = ROOM_ENV;
    },
    compile(camera, onProgress) {
      // The capture renders untoned into a linear target, so it needs its own variant of every shader. compile()
      // points each material at its program for the current target: note them after each pass.
      type Program = { program?: WebGLProgram; isReady(): boolean };
      const programs = new Set<Program>();
      const note = (materials: Set<THREE.Material>) => {
        for (const m of materials) {
          const p = (renderer.properties.get(m) as { currentProgram?: Program }).currentProgram;
          if (p) programs.add(p);
        }
      };
      const target = renderer.getRenderTarget();
      renderer.setRenderTarget(cubeRT);
      note(renderer.compile(scene, camera));
      renderer.setRenderTarget(target);
      note(renderer.compile(scene, camera));
      const all = [...programs];
      const started = performance.now();
      return new Promise((resolve) => {
        const check = () => {
          // A program deleted meanwhile (its materials moved on) counts as done. Give up waiting after 30 s,
          // e.g. if the GPU context was lost.
          const ready = all.filter((p) => p.program === undefined || p.isReady()).length;
          onProgress?.(all.length ? ready / all.length : 1);
          if (ready === all.length || performance.now() - started > 30_000) resolve();
          else setTimeout(check, 30);
        };
        check();
      });
    },
    setQuality(q) {
      if (q === current && !Number.isNaN(time)) return;
      current = q;
      // Low: no shadows, no lamp lights, and the skylight (which only earns its cost through its shadows)
      // folds into the flat fill. Each light is evaluated for every pixel. High and Ultra: sharper sun and
      // overhead shadows; Ultra also doubles the fixtures' shadow maps.
      const enabled = q !== 'low';
      const size = q === 'high' || q === 'ultra' ? 4096 : 2048;
      if (renderer.shadowMap.enabled !== enabled) {
        renderer.shadowMap.enabled = enabled;
        // Shadow sampling is compiled into the shaders.
        scene.traverse((o) => {
          const m = (o as THREE.Mesh).material;
          if (m) for (const x of Array.isArray(m) ? m : [m]) x.needsUpdate = true;
        });
      }
      type Shadowed = THREE.DirectionalLight | THREE.SpotLight;
      const maps: [Shadowed, number][] = [[sun, size], [sky, size / 2]];
      for (const g of Object.values(groups)) {
        for (const l of g.lights) if ((l as THREE.SpotLight).isSpotLight) maps.push([l as THREE.SpotLight, q === 'ultra' ? 1024 : 512]);
      }
      for (const [l, s] of maps) {
        if (l.shadow.mapSize.x === s) continue;
        l.shadow.mapSize.set(s, s);
        l.shadow.map?.dispose();
        l.shadow.map = null;
      }
      if (!Number.isNaN(time)) apply();
    },
    setTimeOfDay(hours) {
      if (hours === time) return false;
      time = hours;
      apply();
      return true;
    },
  };
  lighting.setQuality(quality);
  lighting.setTimeOfDay(hours);
  return lighting;
}
