import { useRef, useMemo, useEffect } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import {
  OrbitControls,
  Float,
  ContactShadows,
  Environment,
  Lightformer,
  Sparkles,
} from '@react-three/drei';

const CAMERA_PRESETS = {
  hero: [3.3, 1.35, 3.6],
  side: [0.1, 0.75, 4.7],
  top: [0.4, 4.3, 1.6],
  heel: [-3.4, 1.25, -2.5],
};

function createShoeProfileShape(length = 3.0, width = 1.02) {
  const s = new THREE.Shape();
  const halfL = length / 2;
  const halfW = width / 2;
  // Heel (left, -x) to rounded toe box (right, +x)
  s.moveTo(-halfL + 0.35, -halfW * 0.72);
  s.bezierCurveTo(-halfL - 0.08, -halfW * 0.72, -halfL - 0.12, halfW * 0.72, -halfL + 0.35, halfW * 0.72);
  // Arch & midfoot taper
  s.bezierCurveTo(-0.35, halfW * 0.65, 0.25, halfW * 0.96, 0.85, halfW * 0.92);
  // Rounded toe
  s.bezierCurveTo(halfL + 0.05, halfW * 0.84, halfL + 0.08, -halfW * 0.78, 0.85, -halfW * 0.88);
  // Outer arch back to heel
  s.bezierCurveTo(0.2, -halfW * 0.92, -0.35, -halfW * 0.64, -halfL + 0.35, -halfW * 0.72);
  return s;
}

function createSideSwooshShape() {
  const s = new THREE.Shape();
  s.moveTo(-0.75, 0.02);
  s.bezierCurveTo(-0.2, -0.18, 0.35, -0.12, 0.95, 0.18);
  s.bezierCurveTo(0.38, -0.02, -0.18, -0.05, -0.68, 0.16);
  s.closePath();
  return s;
}

function GlomeSneakerMesh({ colors, finish }) {
  const groupRef = useRef();
  const upperMatRef = useRef();
  const soleMatRef = useRef();
  const laceMatRef = useRef();
  const accentMatRef = useRef();

  const targetUpper = useMemo(() => new THREE.Color(colors.upper), [colors.upper]);
  const targetSole = useMemo(() => new THREE.Color(colors.sole), [colors.sole]);
  const targetLaces = useMemo(() => new THREE.Color(colors.laces), [colors.laces]);
  const targetAccent = useMemo(() => new THREE.Color(colors.accent), [colors.accent]);

  const geometries = useMemo(() => {
    const outsoleShape = createShoeProfileShape(3.05, 1.06);
    const outsole = new THREE.ExtrudeGeometry(outsoleShape, {
      depth: 0.12,
      bevelEnabled: true,
      bevelThickness: 0.035,
      bevelSize: 0.03,
      bevelSegments: 4,
      curveSegments: 24,
    });
    outsole.rotateX(-Math.PI / 2);

    const midsoleShape = createShoeProfileShape(2.96, 1.0);
    const midsole = new THREE.ExtrudeGeometry(midsoleShape, {
      depth: 0.28,
      bevelEnabled: true,
      bevelThickness: 0.055,
      bevelSize: 0.045,
      bevelSegments: 5,
      curveSegments: 24,
    });
    midsole.rotateX(-Math.PI / 2);

    const upperBaseShape = createShoeProfileShape(2.74, 0.88);
    const upperBase = new THREE.ExtrudeGeometry(upperBaseShape, {
      depth: 0.42,
      bevelEnabled: true,
      bevelThickness: 0.11,
      bevelSize: 0.08,
      bevelSegments: 6,
      curveSegments: 24,
    });
    upperBase.rotateX(-Math.PI / 2);

    const swooshShape = createSideSwooshShape();
    const swoosh = new THREE.ExtrudeGeometry(swooshShape, {
      depth: 0.04,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.01,
      bevelSegments: 3,
    });

    return { outsole, midsole, upperBase, swoosh };
  }, []);

  useEffect(() => {
    return () => {
      Object.values(geometries).forEach((g) => g.dispose());
    };
  }, [geometries]);

  // Smooth real-time PBR color transitions on swatch clicks
  useFrame((_, delta) => {
    const step = Math.min(1, delta * 7.5);
    if (upperMatRef.current) upperMatRef.current.color.lerp(targetUpper, step);
    if (soleMatRef.current) soleMatRef.current.color.lerp(targetSole, step);
    if (laceMatRef.current) laceMatRef.current.color.lerp(targetLaces, step);
    if (accentMatRef.current) accentMatRef.current.color.lerp(targetAccent, step);
  });

  const roughness = finish === 'suede' ? 0.82 : finish === 'patent' ? 0.2 : 0.46;
  const metalness = finish === 'patent' ? 0.18 : 0.06;

  return (
    <group ref={groupRef} position={[0, -0.32, 0]} rotation={[0.04, -0.32, -0.05]}>
      {/* 1. Ground-hugging rubber outsole */}
      <mesh geometry={geometries.outsole} position={[0, -0.1, 0]} castShadow receiveShadow>
        <meshStandardMaterial color="#161b19" roughness={0.78} metalness={0.08} />
      </mesh>

      {/* Outsole tread lugs */}
      {[-0.95, -0.45, 0.05, 0.55, 1.0].map((x, idx) => (
        <mesh key={idx} position={[x, -0.135, 0]} castShadow>
          <boxGeometry args={[0.26, 0.05, 0.82]} />
          <meshStandardMaterial color="#0f1412" roughness={0.85} />
        </mesh>
      ))}

      {/* 2. Sculpted cushioned midsole */}
      <mesh geometry={geometries.midsole} position={[0, 0.02, 0]} castShadow receiveShadow>
        <meshStandardMaterial
          ref={soleMatRef}
          color={colors.sole}
          roughness={0.52}
          metalness={0.04}
        />
      </mesh>

      {/* Heel Air-Cushion Capsule Window */}
      <mesh position={[-0.78, 0.16, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <capsuleGeometry args={[0.11, 0.72, 12, 20]} />
        <meshPhysicalMaterial
          color={colors.accent}
          roughness={0.12}
          metalness={0.1}
          transmission={0.55}
          thickness={0.4}
          ior={1.45}
        />
      </mesh>

      {/* 3. Main Upper Silhouette */}
      <mesh geometry={geometries.upperBase} position={[-0.04, 0.34, 0]} castShadow receiveShadow>
        <meshStandardMaterial
          ref={upperMatRef}
          color={colors.upper}
          roughness={roughness}
          metalness={metalness}
        />
      </mesh>

      {/* Rounded sculpted toe box dome */}
      <mesh position={[0.72, 0.56, 0]} scale={[1.18, 0.55, 0.88]} castShadow receiveShadow>
        <sphereGeometry args={[0.52, 32, 24]} />
        <meshStandardMaterial color={colors.upper} roughness={roughness} metalness={metalness} />
      </mesh>

      {/* Perforated toe-vamp micro-accent */}
      <mesh position={[0.9, 0.74, 0]} rotation={[0, 0, -0.22]} scale={[0.7, 0.16, 0.62]}>
        <cylinderGeometry args={[0.42, 0.46, 0.14, 24]} />
        <meshStandardMaterial color={colors.accent} roughness={0.62} metalness={0.12} />
      </mesh>

      {/* Raised Heel Counter & Collar */}
      <mesh position={[-0.86, 0.86, 0]} rotation={[0, 0, 0.16]} castShadow receiveShadow>
        <cylinderGeometry args={[0.43, 0.48, 0.62, 28]} />
        <meshStandardMaterial color={colors.upper} roughness={roughness} metalness={metalness} />
      </mesh>

      {/* Cushioned Ankle Collar Ring */}
      <mesh position={[-0.78, 1.15, 0]} rotation={[Math.PI / 2, 0.14, 0]} castShadow>
        <torusGeometry args={[0.37, 0.11, 16, 36]} />
        <meshStandardMaterial color={colors.accent} roughness={0.55} metalness={0.08} />
      </mesh>

      {/* Inner Dark Sockliner Cavity */}
      <mesh position={[-0.78, 1.05, 0]} rotation={[0, 0, 0.14]}>
        <cylinderGeometry args={[0.32, 0.3, 0.36, 24]} />
        <meshStandardMaterial color="#141917" roughness={0.9} />
      </mesh>

      {/* Heel Pull Loop Tab */}
      <mesh position={[-1.26, 1.24, 0]} rotation={[0, 0, 0.48]} castShadow>
        <torusGeometry args={[0.11, 0.032, 10, 24]} />
        <meshStandardMaterial
          ref={accentMatRef}
          color={colors.accent}
          roughness={0.35}
          metalness={0.35}
        />
      </mesh>

      {/* Padded Angled Tongue */}
      <mesh position={[-0.18, 1.12, 0]} rotation={[0, 0, -0.58]} castShadow>
        <boxGeometry args={[0.62, 0.13, 0.52]} />
        <meshStandardMaterial color={colors.upper} roughness={roughness} metalness={metalness} />
      </mesh>
      {/* Tongue Gold Label Badge */}
      <mesh position={[-0.22, 1.22, 0]} rotation={[0, 0, -0.58]}>
        <boxGeometry args={[0.18, 0.04, 0.24]} />
        <meshStandardMaterial color="#FFAB69" roughness={0.28} metalness={0.65} />
      </mesh>

      {/* 4. Signature Sculpted Side Accent Stripes (Outer & Inner faces) */}
      <mesh geometry={geometries.swoosh} position={[-0.08, 0.56, 0.48]} castShadow>
        <meshStandardMaterial color={colors.accent} roughness={0.32} metalness={0.38} />
      </mesh>
      <mesh
        geometry={geometries.swoosh}
        position={[-0.08, 0.56, -0.52]}
        castShadow
      >
        <meshStandardMaterial color={colors.accent} roughness={0.32} metalness={0.38} />
      </mesh>

      {/* 5. Crossed 3D Laces + Metallic Eyelets */}
      {[
        { x: 0.44, y: 0.81, zRot: -0.35 },
        { x: 0.28, y: 0.89, zRot: -0.4 },
        { x: 0.12, y: 0.97, zRot: -0.44 },
        { x: -0.04, y: 1.05, zRot: -0.48 },
        { x: -0.2, y: 1.13, zRot: -0.52 },
      ].map((lace, idx) => (
        <group key={idx} position={[lace.x, lace.y, 0]} rotation={[0, 0, lace.zRot]}>
          <mesh rotation={[Math.PI / 2, 0, 0.14]} castShadow>
            <capsuleGeometry args={[0.026, 0.46, 8, 14]} />
            <meshStandardMaterial
              ref={idx === 0 ? laceMatRef : undefined}
              color={colors.laces}
              roughness={0.72}
            />
          </mesh>
          <mesh rotation={[Math.PI / 2, 0, -0.14]} castShadow>
            <capsuleGeometry args={[0.026, 0.46, 8, 14]} />
            <meshStandardMaterial color={colors.laces} roughness={0.72} />
          </mesh>
          {/* Left & Right Gold Eyelets */}
          <mesh position={[0, 0, 0.27]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.032, 0.01, 8, 16]} />
            <meshStandardMaterial color="#FFAB69" roughness={0.25} metalness={0.8} />
          </mesh>
          <mesh position={[0, 0, -0.27]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.032, 0.01, 8, 16]} />
            <meshStandardMaterial color="#FFAB69" roughness={0.25} metalness={0.8} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function CameraRig({ activeView }) {
  const { camera } = useThree();
  const targetPos = useRef(new THREE.Vector3(...CAMERA_PRESETS.hero));
  const isAnimating = useRef(false);

  useEffect(() => {
    const preset = CAMERA_PRESETS[activeView] || CAMERA_PRESETS.hero;
    targetPos.current.set(preset[0], preset[1], preset[2]);
    isAnimating.current = true;
  }, [activeView]);

  useFrame((_, delta) => {
    if (!isAnimating.current) return;
    camera.position.lerp(targetPos.current, Math.min(1, delta * 5));
    camera.lookAt(0, 0.2, 0);
    if (camera.position.distanceTo(targetPos.current) < 0.04) {
      isAnimating.current = false;
    }
  });

  return null;
}

export default function SneakerCanvas3D({
  colors,
  finish,
  activeView = 'hero',
  autoRotate = true,
  isVisible = true,
  reducedMotion = false,
}) {
  return (
    <Canvas
      shadows
      // Cap pixel density to reduce GPU load on high-density phones.
      dpr={[1, 1.5]}
      frameloop={isVisible ? 'always' : 'demand'}
      camera={{ position: CAMERA_PRESETS.hero, fov: 36 }}
      gl={{ antialias: true, alpha: true, powerPreference: 'default' }}
      className="h-full w-full cursor-grab active:cursor-grabbing"
    >
      {/* Procedural Studio Softbox Lighting (100% CSP-safe, zero external HDR network fetches) */}
      <ambientLight intensity={0.55} />
      <spotLight
        position={[5, 7, 5]}
        angle={0.35}
        penumbra={0.8}
        intensity={2.2}
        castShadow
        shadow-mapSize={[1024, 1024]}
        color="#fff6eb"
      />
      <directionalLight position={[-4, 3, -3]} intensity={0.9} color="#FFAB69" />
      <directionalLight position={[0, -2, 3]} intensity={0.4} color="#a7f3d0" />

      <Environment resolution={256}>
        <Lightformer
          form="rect"
          intensity={2.5}
          position={[0, 5, 2]}
          scale={[8, 4, 1]}
          rotation={[Math.PI / 2, 0, 0]}
          color="#fffaf0"
        />
        <Lightformer
          form="circle"
          intensity={2}
          position={[-5, 2, -2]}
          scale={4}
          color="#FFAB69"
        />
        <Lightformer
          form="rect"
          intensity={1.6}
          position={[5, 1, 3]}
          scale={[4, 4, 1]}
          rotation={[0, -Math.PI / 2, 0]}
          color="#d1fae5"
        />
      </Environment>

      <CameraRig activeView={activeView} />

      <Float speed={reducedMotion ? 0 : 2} rotationIntensity={0.32} floatIntensity={0.48} floatingRange={[-0.08, 0.1]}>
        <GlomeSneakerMesh colors={colors} finish={finish} />
      </Float>

      <Sparkles
        count={28}
        scale={[4.8, 2.8, 4.8]}
        size={2.2}
        speed={reducedMotion ? 0 : 0.35}
        opacity={0.45}
        color="#FFAB69"
      />

      <ContactShadows
        position={[0, -0.78, 0]}
        opacity={0.55}
        scale={7}
        blur={2.4}
        far={2.6}
        color="#01120c"
      />

      <OrbitControls
        target={[0, 0.2, 0]}
        enableZoom={false}
        enablePan={false}
        autoRotate={autoRotate && isVisible}
        autoRotateSpeed={1.35}
        minPolarAngle={Math.PI / 5}
        maxPolarAngle={Math.PI / 1.85}
      />
    </Canvas>
  );
}
