/**
 * Strict GPU & WebGL memory hygiene utilities.
 * Ensures every BufferGeometry, Material, Texture, EffectComposer, and WebGLRenderer
 * is completely released on scene unmount so GPU memory stays flat across stages.
 */

export function disposeMaterial(material) {
  if (!material) return;
  if (Array.isArray(material)) {
    material.forEach(disposeMaterial);
    return;
  }

  for (const key of Object.keys(material)) {
    const val = material[key];
    if (val && typeof val === 'object' && typeof val.dispose === 'function' && val.isTexture) {
      val.dispose();
    }
  }

  if (material.uniforms) {
    for (const uniform of Object.values(material.uniforms)) {
      if (uniform?.value?.isTexture && typeof uniform.value.dispose === 'function') {
        uniform.value.dispose();
      }
    }
  }

  if (typeof material.dispose === 'function') {
    material.dispose();
  }
}

export function disposeSceneResources(scene, renderer, composer = null, passes = []) {
  if (scene) {
    scene.traverse((obj) => {
      if (obj.geometry && typeof obj.geometry.dispose === 'function') {
        obj.geometry.dispose();
      }
      if (obj.material) {
        disposeMaterial(obj.material);
      }
    });
    scene.clear();
  }

  if (Array.isArray(passes)) {
    for (const pass of passes) {
      if (pass && typeof pass.dispose === 'function') {
        pass.dispose();
      }
    }
  }

  if (composer) {
    if (composer.renderTarget1 && typeof composer.renderTarget1.dispose === 'function') {
      composer.renderTarget1.dispose();
    }
    if (composer.renderTarget2 && typeof composer.renderTarget2.dispose === 'function') {
      composer.renderTarget2.dispose();
    }
    if (typeof composer.dispose === 'function') {
      composer.dispose();
    }
  }

  if (renderer) {
    if (renderer.renderLists && typeof renderer.renderLists.dispose === 'function') {
      renderer.renderLists.dispose();
    }
    renderer.dispose();
    if (renderer.domElement && renderer.domElement.parentNode) {
      renderer.domElement.parentNode.removeChild(renderer.domElement);
    }
  }
}
