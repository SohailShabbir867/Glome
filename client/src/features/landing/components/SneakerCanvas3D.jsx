import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, useGLTF } from '@react-three/drei';
import * as THREE from 'three';

// Shopify's textured model contains three complete, authored material variants.
const MODEL_URL = '/models/materials-variants-shoe.glb';
const variantIndex = { midnight: 0, beach: 1, street: 2 };

function Sneaker({ variant, onFailure }) {
  const { scene, parser } = useGLTF(MODEL_URL);
  const [materials, setMaterials] = useState(null);
  const model = useMemo(() => {
    const copy = scene.clone(true);
    const bounds = new THREE.Box3().setFromObject(copy);
    const center = bounds.getCenter(new THREE.Vector3());
    const size = bounds.getSize(new THREE.Vector3());
    const scale = 3 / Math.max(size.x, size.y, size.z);
    // Center the authored scene without changing its original UVs or material maps.
    return { copy, scale, center };
  }, [scene]);

  useEffect(() => {
    let alive = true;
    Promise.all([0, 1, 2].map((index) => parser.getDependency('material', index)))
      .then((loaded) => { if (alive) setMaterials(loaded); })
      .catch(() => { if (alive) onFailure(); });
    return () => { alive = false; };
  }, [parser, onFailure]);

  useEffect(() => {
    if (!materials) return;
    // Each selection swaps the entire textured colorway, including the laces and sole.
    model.copy.traverse((object) => {
      if (object.isMesh) object.material = materials[variantIndex[variant] ?? 0];
    });
  }, [model, materials, variant]);

  return (
    <group scale={model.scale}>
      <group position={[-model.center.x, -model.center.y, -model.center.z]}>
        <primitive object={model.copy} />
      </group>
    </group>
  );
}

const views = { hero: [2.5, 1.65, 4.12], side: [0, .69, 4.84], top: [0, 4.86, .02], heel: [-4.4, 1.32, -2.25] };
function CameraRig({ activeView, revision, controls, reducedMotion }) {
  const { camera, size } = useThree();
  const target = useRef(null);
  const last = useRef('');
  useFrame((_, dt) => {
    const key = [activeView, revision, size.width, size.height].join('-');
    if (key !== last.current) {
      if (activeView === 'free') {
        last.current = key;
        target.current = null;
        return;
      }
      const factor = Math.max(.91, size.height / size.width * 1.18);
      target.current = new THREE.Vector3(...views[activeView]).multiplyScalar(factor);
      if (!last.current || reducedMotion) camera.position.copy(target.current);
      last.current = key;
    }
    if (!target.current) return;
    const next = target.current;
    const distance = THREE.MathUtils.lerp(camera.position.length(), next.length(), Math.min(1, dt * 9));
    camera.position.lerp(next, Math.min(1, dt * 9)).setLength(distance);
    if (camera.position.distanceTo(next) < .008) {
      camera.position.copy(next);
      target.current = null;
    }
    controls.current?.update();
  });
  return null;
}

export default function SneakerCanvas3D({ variant, activeView, revision, autoRotate, isVisible, reducedMotion, onDrag, onFailure }) {
  const controls = useRef(null);
  return (
    <Canvas aria-label="Interactive sneaker. Drag to rotate, or use the view controls."
      dpr={[1, 1.5]} frameloop={isVisible ? 'always' : 'never'}
      camera={{ position: views.hero, fov: 36, near: .1, far: 50 }}
      gl={{ antialias: true, alpha: true }}
      onCreated={({ gl }) => gl.domElement.addEventListener('webglcontextlost', onFailure, { once: true })}
      className="cursor-grab active:cursor-grabbing">
      {/* Soft studio lights retain contrast in the original texture and normal maps. */}
      <hemisphereLight args={['#fffaf2', '#bbb4a9', 1.8]} />
      <directionalLight position={[4, 5, 3]} intensity={2.2} />
      <directionalLight position={[-3, 3, -4]} intensity={1.4} color="#fff5e8" />
      <CameraRig activeView={activeView} revision={revision} controls={controls} reducedMotion={reducedMotion} />
      <Sneaker variant={variant} onFailure={onFailure} />
      <OrbitControls ref={controls} enableZoom={false} enablePan={false} enableDamping={false}
        onStart={onDrag} autoRotate={autoRotate && isVisible} autoRotateSpeed={1.18}
        minPolarAngle={.002} maxPolarAngle={Math.PI * .74} />
    </Canvas>
  );
}
