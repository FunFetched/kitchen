import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

/**
 * Ambient occlusion that leaves transparent surfaces out. GTAOPass renders the scene's normals and depth for
 * its own use; window glass and the aim highlight would otherwise count as solid surfaces and darken what is
 * behind them.
 */
class SolidGTAOPass extends GTAOPass {
  _overrideVisibility() {
    const self = this as unknown as { scene: THREE.Scene; _visibilityCache: THREE.Object3D[] };
    const cache = self._visibilityCache;
    self.scene.traverse((o) => {
      const m = (o as THREE.Mesh).material;
      const transparent = !!m && !Array.isArray(m) && m.transparent;
      if (o.visible && ((o as THREE.Mesh).isMesh ? transparent : (o as THREE.Line).isLine || (o as THREE.Points).isPoints)) {
        o.visible = false;
        cache.push(o);
      }
    });
  }
}

export interface UltraPipeline {
  render(): void;
  setSize(width: number, height: number, pixelRatio: number): void;
  dispose(): void;
}

/**
 * The Ultra quality render: the scene into a multisampled HDR target, ground-truth ambient occlusion (GTAO,
 * so corners, joints and the gaps under things darken the way real indirect light does, whichever light it
 * comes from), then tone mapping and colour conversion. All sizes in world units (metres).
 */
export function createUltraPipeline(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera): UltraPipeline {
  const size = renderer.getSize(new THREE.Vector2());
  const target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  const ao = new SolidGTAOPass(scene, camera, size.x, size.y);
  ao.updateGtaoMaterial({ radius: 0.35, distanceExponent: 1.5, thickness: 1, scale: 1, samples: 16 });
  ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 16 });
  ao.blendIntensity = 0.85;
  composer.addPass(ao);
  composer.addPass(new OutputPass());
  return {
    render: () => composer.render(),
    setSize(width, height, pixelRatio) {
      composer.setPixelRatio(pixelRatio);
      composer.setSize(width, height);
    },
    dispose() {
      composer.dispose();
      ao.dispose();
    },
  };
}
