// Real reflections of the street in the car's paint, glass and chrome.
// A small panorama is taken from where the car is, one side per frame, and renewed as the car moves on.
import * as THREE from 'three';

export function createReflections(renderer, scene, carObject, hidden) {
  const target = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType }), eye = new THREE.CubeCamera(0.5, 900, target);
  const pmrem = new THREE.PMREMGenerator(renderer), materials = new Set(), at = new THREE.Vector3(1e6, 0, 0);
  scene.add(eye); let soft = null, side = -1;
  carObject.traverse(o => { if (o.isMesh && o.material.isMeshStandardMaterial) materials.add(o.material); });
  function shoot(i) {
    const was = hidden.map(o => o.visible), shadows = renderer.shadowMap.autoUpdate; hidden.forEach(o => { o.visible = false; });
    renderer.shadowMap.autoUpdate = i < 0; renderer.setRenderTarget(target, Math.max(0, i)); renderer.render(scene, eye.children[Math.max(0, i)]);
    renderer.setRenderTarget(null); renderer.shadowMap.autoUpdate = shadows; hidden.forEach((o, k) => { o.visible = was[k]; });
  }
  function finish() {
    soft = pmrem.fromCubemap(target.texture, soft); for (const m of materials) { if (m.envMap !== soft.texture) { m.envMap = soft.texture; m.needsUpdate = true; } }
  }
  function place() {
    at.copy(carObject.position); eye.position.set(at.x, at.y + 1.1, at.z);
    if (eye.coordinateSystem !== renderer.coordinateSystem) { eye.coordinateSystem = renderer.coordinateSystem; eye.updateCoordinateSystem(); }
    eye.updateMatrixWorld(true);
  }
  return {
    get map() { return soft?.texture ?? null; },
    now() { place(); shoot(-1); for (let i = 1; i < 6; i++) shoot(i); finish(); side = -1; },
    update() {
      if (!soft) return this.now();
      if (side < 0) { if (at.distanceTo(carObject.position) < 14) return; place(); side = 0; }
      if (side < 6) shoot(side++); else { finish(); side = -1; }
    },
  };
}
