import { useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Cross sections from the heel to the toe, in local model coordinates.
// Each station gives the lengthwise position, half-width and height of the vamp.
const stations = [
  [-1.5, 0, -.13], [-1.48, .135, .1], [-1.43, .25, .44], [-1.32, .355, .61],
  [-1.13, .413, .63], [-.85, .429, .56], [-.6, .415, .53], [-.38, .398, .6],
  [-.25, .398, .69], [-.13, .406, .65], [.12, .444, .47], [.41, .505, .27],
  [.69, .532, .175], [.91, .513, .15], [1.17, .445, .125], [1.35, .343, .086],
  [1.46, .194, .026], [1.5, 0, -.04],
];
const last = new THREE.CatmullRomCurve3(stations.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', .48);
const section = (t) => last.getPoint(Math.min(1, Math.max(0, t / (stations.length - 1))));
const rise = (x) => .19 * Math.pow(Math.max(0, (x - .82) / .68), 2) + .07 * Math.pow(Math.max(0, (-x - 1.15) / .35), 2);
const seam = (x) => -.245 - .045 * x + rise(x);
const power = (value, p) => Math.sign(value) * Math.pow(Math.abs(value), p);

// Reuse a single fitted surface for the upper, sewn overlays, eyelets and laces.
// The opening is recessed into the shoe so the lining stays inside the collar.
function upper(t, a, offset = 0) {
  const { x, y: width, z: height } = section(t);
  const z = (width + offset) * power(Math.sin(a), .82);
  const y = seam(x) + (height - seam(x) + offset) * power(Math.cos(a), .79);
  const r = Math.hypot((x + .85) / .466, z / .302);
  const recess = .52 * (1 - THREE.MathUtils.smoothstep(r, .77, .99)) * THREE.MathUtils.smoothstep(y, 0, .36);
  return [x, y - recess, z];
}

// Indexed grids keep normals continuous across the curved leather and rubber surfaces.
function surface(cols, rows, point) {
  const vertices = [];
  const indices = [];
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= cols; i++) {
      vertices.push(...point(i / cols, j / rows));
      if (!i || !j) continue;
      const k = j * (cols + 1) + i;
      indices.push(k - cols - 2, k - 1, k, k - cols - 2, k, k - cols - 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function cord(points, radius, closed = false) {
  const path = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), closed);
  return new THREE.TubeGeometry(path, points.length * 2, radius, 8, closed);
}

function makeShoe() {
  const parts = [];
  const add = (material, geometry) => parts.push({ material, geometry });
  const samples = (n, fn) => Array.from({ length: n }, (_, i) => fn(i / (n - 1)));
  const halfPi = Math.PI / 2;
  const end = stations.length - 1;
  add('upper', surface(124, 72, (u, v) => upper(end * u, (v * 2 - 1) * halfPi)));

  // Layer the outsole, flexible midsole, piping and a narrow welt along the same curved last.
  const sole = (t, s, depth, scale) => {
    const { x, y: width } = section(t);
    return [x * scale, seam(x) - depth * (.32 - x * .044), width * scale * s];
  };
  for (const [material, depth, thickness, scale] of [
    ['sole', -.035, .78, 1.055], ['rubber', .742, .255, 1.04], ['sole', -.072, .095, 1.033],
  ]) {
    for (const side of [-1, 1]) {
      add(material, surface(100, 16, (u, v) => sole(end * u, side, depth + v * thickness,
        scale - .04 * Math.pow(Math.abs(2 * v - 1), 5))));
    }
    for (const edge of [0, 1]) {
      add(material, surface(100, 2, (u, v) => sole(end * u, 2 * v - 1, depth + edge * thickness, scale - .04)));
    }
  }
  // Rounded tread ribs sit just below the outsole without protruding through the toe.
  for (let i = 0; i < 18; i++) {
    const t = 2 + i * .76;
    add('rubber', cord(samples(11, (v) => sole(t + .12 * Math.abs(v - .5), 1.8 * v - .9, .994, 1)), .026));
  }

  // A padded ankle rim, stitched toe guard and heel counter follow the shape of the upper.
  add('lining', cord(samples(73, (u) => {
    const angle = u * Math.PI * 2;
    const x = -.85 + .46 * Math.cos(angle);
    let lo = 0, hi = end;
    for (let i = 0; i < 13; i++) {
      const mid = (lo + hi) / 2;
      if (section(mid).x < x) lo = mid;
      else hi = mid;
    }
    const a = Math.asin(power(.3 * Math.sin(angle) / section(lo).y, 1 / .82));
    return upper(lo, a, .017);
  }), .039, true));
  const toe = (v) => 13.92 - 2.2 * Math.pow(v * 2 - 1, 2);
  add('trim', surface(28, 50, (u, v) => upper(toe(v) + (end - toe(v)) * u, (v * 2 - 1) * halfPi, .016)));
  add('thread', cord(samples(49, (v) => upper(toe(v) + .06, (v * 2 - 1) * halfPi, .023)), .006));
  for (const side of [-1, 1]) {
    add('trim', surface(46, 18, (u, v) => upper((3.6 + v * 2.3) * u, side * (.31 + v * 1.26), .017)));
    // Two shaped panels on each side create a continuous inlaid stripe.
    add('accent', surface(48, 6, (u, v) => upper(3.1 + u * 8.5, side * (.72 + .51 * Math.sin(u * Math.PI) + v * (.2 - .135 * u)), .032)));
    add('trim', surface(40, 8, (u, v) => upper(7.45 + u * 4.9, side * (.37 + v * .19), .018)));
    add('thread', cord(samples(24, (u) => upper(7.58 + u * 4.66, side * .54, .026)), .006));
  }
  // Add a stitched heel counter and an inset band following the edge of the midsole.
  for (const side of [-1, 1]) {
    add('thread', cord(samples(42, (u) => upper(3.6 + u * 2.3, side * (.31 + u * 1.246), .023)), .004));
    add('welt', cord(samples(80, (u) => sole(.6 + u * (end - 1.2), side, .55, 1.054)), .009));
    // The ventilation holes sit on the toe box between the final lace and the toe guard.
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 4 - row; col++) {
        const pos = upper(12.56 + row * .39, side * (.072 + col * .142), .002);
        add('vent', new THREE.SphereGeometry(.014, 8, 6).translate(...pos));
      }
    }
  }
  // A raised tongue and crossing laces use the actual height at every sample.
  add('upper', surface(48, 16, (u, v) => upper(7.15 + u * 5.05, (v * 2 - 1) * .37, .047)));
  add('accent', surface(8, 10, (u, v) => upper(7.6 + u * .56, (v * 2 - 1) * .21, .06)));
  for (let row = 0; row < 6; row++) {
    const t = 8.55 + row * .654;
    for (const side of [-1, 1]) {
      add('accent', cord(samples(19, (u) => upper(t + .16 * Math.cos(u * 2 * Math.PI),
        side * (.435 + .05 * Math.sin(u * 2 * Math.PI)), .037)), .009, true));
      if (row === 5 && side === 1) continue;
      add('laces', cord(samples(20, (u) => upper(t + (row < 5 ? .654 * u : 0), side * .435 * (1 - 2 * u),
        .048 + (.045 + side * .021) * Math.sin(Math.PI * u))), .019));
    }
  }
  // Batch static details by material so changing a colour updates one mesh per part.
  const grouped = new Map();
  for (const { material, geometry } of parts) {
    geometry.deleteAttribute('uv');
    if (!grouped.has(material)) grouped.set(material, []);
    grouped.get(material).push(geometry);
  }
  return [...grouped].map(([material, pieces]) => {
    const geometry = mergeGeometries(pieces);
    pieces.forEach((piece) => piece.dispose());
    return { material, geometry };
  });
}

function Sneaker({ colors, finish }) {
  const parts = useMemo(makeShoe, []);
  const trim = new THREE.Color(colors.upper).lerp(new THREE.Color('#a69880'), .135);
  // Preserve the user's chosen colours while adding contrast at the collar, tread and seams.
  const shade = (color, factor) => new THREE.Color(color).multiplyScalar(factor);
  const palette = { ...colors, trim, lining: shade(colors.upper, .33), thread: colors.sole,
    welt: shade(colors.sole, .52), vent: shade(colors.upper, .13), rubber: shade(colors.sole, .12) };
  const roughness = { leather: .52, patent: .17, suede: .94 }[finish];
  return (
    <group>
      {parts.map(({ material, geometry }, index) => (
        <mesh key={index} geometry={geometry}>
          <meshStandardMaterial side={THREE.DoubleSide} color={palette[material]}
            roughness={['upper', 'trim'].includes(material) ? roughness : .72} />
        </mesh>
      ))}
    </group>
  );
}

// Hold a selected angle even when spin was previously enabled. Reapply on resize or repeat selection.
const views = { hero: [2.5, 1.65, 4.12], side: [0, .69, 4.84], top: [0, 4.86, .02], heel: [-4.4, 1.32, -2.25] };
function CameraRig({ activeView, revision, controls, reducedMotion }) {
  const { camera, size } = useThree();
  const target = useRef(null);
  const last = useRef('');
  useFrame((_, dt) => {
    const key = [activeView, revision, size.width, size.height].join('-');
    if (key !== last.current) {
      // A manual orbit takes priority over an unfinished camera transition.
      if (activeView === 'free') {
        last.current = key;
        target.current = null;
        return;
      }
      // Fit both axes and preserve the margins around the longest side of the shoe.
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

export default function SneakerCanvas3D({ colors, finish, activeView, revision, autoRotate, isVisible, reducedMotion, onDrag, onFailure }) {
  const controls = useRef(null);
  return (
    <Canvas
      aria-label="Interactive sneaker. Drag to rotate, or use the view controls."
      dpr={[1, 1.5]} frameloop={isVisible ? 'always' : 'never'}
      camera={{ position: views.hero, fov: 36, near: .1, far: 50 }}
      gl={{ antialias: true, alpha: true }}
      onCreated={({ gl }) => gl.domElement.addEventListener('webglcontextlost', onFailure, { once: true })}
      className="cursor-grab active:cursor-grabbing"
    >
      {/* Local soft lighting keeps the silhouette readable without external HDR or shadow downloads. */}
      <hemisphereLight args={['#fffaf2', '#dcc5b2', 1.6]} />
      <directionalLight position={[4, 5, 3]} intensity={2.25} />
      <directionalLight position={[-3, 3, -4]} intensity={2.7} color="#ffedd9" />
      <directionalLight position={[-4, 1, 4]} intensity={1.05} />
      <CameraRig activeView={activeView} revision={revision} controls={controls} reducedMotion={reducedMotion} />
      <Sneaker colors={colors} finish={finish} />
      <OrbitControls ref={controls} enableZoom={false} enablePan={false} enableDamping={false}
        onStart={onDrag} autoRotate={autoRotate && isVisible} autoRotateSpeed={1.18}
        minPolarAngle={.002} maxPolarAngle={Math.PI * .74} />
    </Canvas>
  );
}
