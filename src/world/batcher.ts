import * as THREE from 'three';
import { MAT } from './materials';

/**
 * Draws every mesh that uses one of the shared MAT materials through one BatchedMesh per material,
 * so the whole scene costs about one draw call per material instead of one per mesh and material.
 *
 * The original meshes stay where they are as invisible stand-ins: they keep their transforms,
 * parents and visibility, so animation, raycast picking and the highlight overlay all work as
 * before. Each frame `sync` copies their world matrices and visibility into the batches, and
 * rebuilds only the batches whose stand-ins were added or removed.
 */

/** Stand-ins render with this: the renderer skips invisible materials, raycasts still hit the mesh. */
const STAND_IN = new THREE.MeshBasicMaterial({ visible: false });

const BATCHABLE = new Set<THREE.Material>(Object.values(MAT));
/** Materials that should not block sunlight. */
const NO_SHADOW = new Set<THREE.Material>([MAT.glass, MAT.stoveGlass, MAT.fire]);

interface Piece {
  mesh: THREE.Mesh;
  instance: number;
  /** Last world matrix copied into the batch, to skip unchanged ones. */
  matrix: Float32Array;
  visible: boolean;
}

interface Batch {
  mesh: THREE.BatchedMesh;
  pieces: Piece[];
}

interface StandIn {
  /** Material and index range of each piece this mesh contributes. */
  parts: { mat: THREE.Material; start: number; count: number }[];
  seen: boolean;
}

export class Batcher {
  /** Holds the batches. Add it to the scene, not under a scaled group: instance matrices are world matrices. */
  readonly root = new THREE.Group();
  private batches = new Map<THREE.Material, Batch>();
  private standIns = new Map<THREE.Mesh, StandIn>();
  private subGeoms = new WeakMap<THREE.BufferGeometry, Map<string, THREE.BufferGeometry>>();

  constructor() {
    this.root.name = 'batches';
  }

  /** Draw calls this batcher issues per pass (one per batch), for the stats readout. */
  get batchCount() {
    return this.batches.size;
  }

  /**
   * Adopt new meshes under `world`, drop removed ones, and copy transforms and visibility into the
   * batches. Call after `scene.updateMatrixWorld()`. Returns true when any batch was rebuilt.
   */
  sync(world: THREE.Object3D): boolean {
    const dirty = new Set<THREE.Material>();
    for (const s of this.standIns.values()) s.seen = false;

    world.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const known = this.standIns.get(m);
      if (known) {
        known.seen = true;
        return;
      }
      const parts = this.adopt(m);
      if (!parts) return;
      this.standIns.set(m, { parts, seen: true });
      for (const p of parts) dirty.add(p.mat);
    });

    for (const [m, s] of this.standIns) {
      if (s.seen) continue;
      this.standIns.delete(m);
      for (const p of s.parts) dirty.add(p.mat);
    }

    for (const mat of dirty) this.rebuild(mat);
    for (const b of this.batches.values()) this.update(b);
    return dirty.size > 0;
  }

  /** Turn a mesh into a stand-in if all its materials are batchable. Returns its pieces, or null. */
  private adopt(m: THREE.Mesh) {
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    if (!mats.length || mats.some((x) => !BATCHABLE.has(x))) return null;
    const g = m.geometry;
    const total = g.index ? g.index.count : g.getAttribute('position').count;
    const parts: StandIn['parts'] = [];
    if (Array.isArray(m.material)) {
      for (const gr of g.groups) {
        const mat = m.material[gr.materialIndex ?? 0];
        if (mat) parts.push({ mat, start: gr.start, count: Math.min(gr.count, total - gr.start) });
      }
    } else {
      parts.push({ mat: m.material, start: 0, count: total });
    }
    m.material = STAND_IN;
    return parts;
  }

  private rebuild(mat: THREE.Material) {
    const old = this.batches.get(mat);
    if (old) {
      old.mesh.removeFromParent();
      old.mesh.dispose();
      this.batches.delete(mat);
    }

    const attrs = mat.vertexColors ? ['position', 'normal', 'color'] : ['position', 'normal', 'uv'];
    const uses: { mesh: THREE.Mesh; geom: THREE.BufferGeometry }[] = [];
    const unique = new Set<THREE.BufferGeometry>();
    for (const [mesh, s] of this.standIns) {
      for (const p of s.parts) {
        if (p.mat !== mat || p.count <= 0) continue;
        const geom = this.subGeometry(mesh.geometry, p.start, p.count, attrs);
        uses.push({ mesh, geom });
        unique.add(geom);
      }
    }
    if (!uses.length) return;

    let verts = 0;
    let indices = 0;
    for (const g of unique) {
      verts += g.getAttribute('position').count;
      indices += g.index!.count;
    }
    const bm = new THREE.BatchedMesh(uses.length, verts, indices, mat);
    bm.name = `batch:${mat.name || mat.uuid.slice(0, 8)}`;
    // The batch's own bounds go stale as parts move, so it is never culled as a whole. Opaque batches also skip
    // per-instance culling and sorting: drawing the whole (small) scene costs the GPU less than the CPU spends
    // culling and sorting hundreds of instances every frame. Transparent glass still sorts back to front.
    bm.frustumCulled = false;
    bm.perObjectFrustumCulled = mat.transparent;
    bm.sortObjects = mat.transparent;
    bm.castShadow = !NO_SHADOW.has(mat) && !mat.transparent;
    bm.receiveShadow = true;
    const ids = new Map<THREE.BufferGeometry, number>();
    for (const g of unique) ids.set(g, bm.addGeometry(g));
    const pieces = uses.map(({ mesh, geom }) => ({ mesh, instance: bm.addInstance(ids.get(geom)!), matrix: new Float32Array(16).fill(NaN), visible: true }));
    this.root.add(bm);
    this.batches.set(mat, { mesh: bm, pieces });
  }

  /** Copy changed world matrices and effective visibility from the stand-ins into the batch. */
  private update(b: Batch) {
    for (const p of b.pieces) {
      const e = p.mesh.matrixWorld.elements;
      let same = true;
      for (let i = 0; i < 16; i++) {
        if (p.matrix[i] !== e[i]) {
          same = false;
          break;
        }
      }
      if (!same) {
        p.matrix.set(e);
        b.mesh.setMatrixAt(p.instance, p.mesh.matrixWorld);
      }
      let vis = true;
      for (let o: THREE.Object3D | null = p.mesh; o; o = o.parent) {
        if (!o.visible) {
          vis = false;
          break;
        }
      }
      if (vis !== p.visible) {
        p.visible = vis;
        b.mesh.setVisibleAt(p.instance, vis);
      }
    }
  }

  /** A compact, indexed copy of one index range of `src`, with exactly `attrs`. Cached per source geometry. */
  private subGeometry(src: THREE.BufferGeometry, start: number, count: number, attrs: string[]) {
    const key = `${start}:${count}:${attrs.join(',')}`;
    let cache = this.subGeoms.get(src);
    if (!cache) this.subGeoms.set(src, (cache = new Map()));
    const hit = cache.get(key);
    if (hit) return hit;

    const n = src.getAttribute('position').count;
    const index = src.index;
    const remap = new Int32Array(n).fill(-1);
    const order: number[] = [];
    const idx = new Uint32Array(count);
    for (let i = 0; i < count; i++) {
      const v = index ? index.getX(start + i) : start + i;
      if (remap[v] < 0) {
        remap[v] = order.length;
        order.push(v);
      }
      idx[i] = remap[v];
    }
    const out = new THREE.BufferGeometry();
    for (const name of attrs) {
      const a = src.getAttribute(name) as THREE.BufferAttribute | undefined;
      const size = name === 'uv' ? 2 : 3;
      const arr = new Float32Array(order.length * size);
      if (a) {
        for (let i = 0; i < order.length; i++) for (let c = 0; c < size; c++) arr[i * size + c] = a.getComponent(order[i], c);
      } else if (name === 'color') arr.fill(1);
      out.setAttribute(name, new THREE.BufferAttribute(arr, size));
    }
    out.setIndex(new THREE.BufferAttribute(idx, 1));
    if (!src.getAttribute('normal')) out.computeVertexNormals();
    out.computeBoundingBox();
    out.computeBoundingSphere();
    cache.set(key, out);
    return out;
  }
}
