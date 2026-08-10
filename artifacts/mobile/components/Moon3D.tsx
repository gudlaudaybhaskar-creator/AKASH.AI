import React, { Suspense, useEffect, useRef, useMemo, useState, useCallback } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, Stars } from '@react-three/drei';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Feather } from '@expo/vector-icons';
import { BASE_URL } from '@/app/_layout';

// ─── GLB Moon URLs — moon_small first (fast), LRO 15k as high-detail fallback ─
const getGlbUrls = () => [
  `${BASE_URL}/assets/moon_small.glb`,
  `${BASE_URL}/assets/Moon_NASA_LRO_15k_Grid_Small.glb`,
];

// ─── Seeded PRNG for procedural texture ──────────────────────────────────────
function mulberry32(seed: number) {
  return () => {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// ─── Procedural lunar texture (last-resort fallback) ─────────────────────────
function buildProceduralTex(size = 1024): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = mulberry32(0xDEADBEEF);

  ctx.fillStyle = '#b8b2a8';
  ctx.fillRect(0, 0, size, size);

  for (const m of [
    { cx: 0.35, cy: 0.40, rx: 0.22, ry: 0.18 },
    { cx: 0.60, cy: 0.30, rx: 0.14, ry: 0.12 },
    { cx: 0.55, cy: 0.55, rx: 0.10, ry: 0.09 },
    { cx: 0.72, cy: 0.48, rx: 0.08, ry: 0.07 },
    { cx: 0.30, cy: 0.65, rx: 0.09, ry: 0.07 },
  ]) {
    const grd = ctx.createRadialGradient(m.cx * size, m.cy * size, 0, m.cx * size, m.cy * size, Math.max(m.rx, m.ry) * size);
    grd.addColorStop(0.0, 'rgba(100,98,93,0.88)');
    grd.addColorStop(0.5, 'rgba(112,108,102,0.70)');
    grd.addColorStop(1.0, 'rgba(120,115,108,0.00)');
    ctx.save(); ctx.translate(m.cx * size, m.cy * size); ctx.scale(m.rx / m.ry, 1);
    ctx.beginPath(); ctx.arc(0, 0, m.ry * size, 0, Math.PI * 2); ctx.fillStyle = grd; ctx.fill(); ctx.restore();
  }

  const img = ctx.getImageData(0, 0, size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (rand() - 0.5) * 28;
    img.data[i] = Math.min(255, Math.max(0, img.data[i] + n));
    img.data[i + 1] = Math.min(255, Math.max(0, img.data[i + 1] + n * 0.95));
    img.data[i + 2] = Math.min(255, Math.max(0, img.data[i + 2] + n * 0.88));
  }
  ctx.putImageData(img, 0, 0);

  for (const c of [
    ...Array.from({ length: 8 }, () => ({ cx: rand(), cy: rand(), r: 0.04 + rand() * 0.06, d: 0.9 })),
    ...Array.from({ length: 80 }, () => ({ cx: rand(), cy: rand(), r: 0.003 + rand() * 0.018, d: 0.75 })),
    ...Array.from({ length: 200 }, () => ({ cx: rand(), cy: rand(), r: 0.001 + rand() * 0.005, d: 0.6 })),
  ]) {
    const px = c.cx * size, py = c.cy * size, r = c.r * size;
    const rim = ctx.createRadialGradient(px, py, r * 0.7, px, py, r * 1.35);
    rim.addColorStop(0, 'rgba(0,0,0,0)'); rim.addColorStop(0.5, `rgba(210,205,195,${0.3 * c.d})`); rim.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.beginPath(); ctx.arc(px, py, r * 1.35, 0, Math.PI * 2); ctx.fillStyle = rim; ctx.fill();
    const pit = ctx.createRadialGradient(px - r * 0.15, py - r * 0.15, 0, px, py, r);
    pit.addColorStop(0, `rgba(55,53,50,${0.85 * c.d})`); pit.addColorStop(0.6, `rgba(80,77,72,${0.55 * c.d})`); pit.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fillStyle = pit; ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 8;
  return tex;
}

// ─── GLB Moon loader ──────────────────────────────────────────────────────────
interface GLBMoonProps {
  wireframe: boolean;
  autoRotate: boolean;
  onProgress: (p: number) => void;
  onLoaded: (name: string) => void;
  onFallback: () => void;
}

const GLBMoon = ({ wireframe, autoRotate, onProgress, onLoaded, onFallback }: GLBMoonProps) => {
  const groupRef = useRef<THREE.Group>(null);
  const [scene, setScene] = useState<THREE.Object3D | null>(null);

  useEffect(() => {
    let cancelled = false;
    const loader = new GLTFLoader();

    const tryLoad = async (urls: string[], idx = 0): Promise<void> => {
      if (idx >= urls.length) { if (!cancelled) onFallback(); return; }
      try {
        await new Promise<void>((resolve, reject) => {
          loader.load(
            urls[idx],
            (gltf) => {
              if (cancelled) { resolve(); return; }
              const root = gltf.scene;

              // Auto-center & fit to radius ~2
              const box = new THREE.Box3().setFromObject(root);
              const center = box.getCenter(new THREE.Vector3());
              const size = box.getSize(new THREE.Vector3());
              const maxDim = Math.max(size.x, size.y, size.z);
              root.position.sub(center.multiplyScalar(maxDim > 0 ? 4.0 / maxDim : 1));
              root.scale.setScalar(maxDim > 0 ? 4.0 / maxDim : 1);

              // Enhance materials for regolith look
              root.traverse((child) => {
                const mesh = child as THREE.Mesh;
                if (!mesh.isMesh) return;
                mesh.castShadow = true;
                mesh.receiveShadow = true;
                const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
                mats.forEach((mat: any) => {
                  if (mat.isMeshStandardMaterial) {
                    mat.roughness = Math.max(mat.roughness ?? 0, 0.88);
                    mat.metalness = Math.min(mat.metalness ?? 1, 0.04);
                    if (!mat.map) mat.color.set('#9c9890');
                    mat.wireframe = wireframe;
                    mat.needsUpdate = true;
                  } else if (mat.isMeshPhongMaterial) {
                    mat.wireframe = wireframe;
                  }
                });
              });

              setScene(root);
              onProgress(100);
              onLoaded(idx === 0 ? 'NASA GLB (Moon Small)' : 'NASA LRO 15k Grid');
              resolve();
            },
            (xhr) => { if (xhr.lengthComputable) onProgress(Math.round((xhr.loaded / xhr.total) * 95)); },
            reject
          );
        });
      } catch {
        console.warn(`GLB load failed for ${urls[idx]}, trying next…`);
        await tryLoad(urls, idx + 1);
      }
    };

    tryLoad(getGlbUrls());
    return () => { cancelled = true; };
  }, []);

  // Live wireframe toggle
  useEffect(() => {
    if (!scene) return;
    scene.traverse((child: any) => {
      if (!child.isMesh) return;
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      mats.forEach((m: any) => { if ('wireframe' in m) m.wireframe = wireframe; });
    });
  }, [wireframe, scene]);

  useFrame((_, delta) => {
    if (groupRef.current && autoRotate) groupRef.current.rotation.y += delta * 0.035;
  });

  if (!scene) return null;
  return <group ref={groupRef}><primitive object={scene} /></group>;
};

// ─── Procedural sphere fallback ───────────────────────────────────────────────
const ProceduralMoon = ({ wireframe = false, autoRotate = true }: { wireframe?: boolean; autoRotate?: boolean }) => {
  const meshRef = useRef<THREE.Mesh>(null);
  const { gl } = useThree();
  const tex = useMemo(() => {
    const t = buildProceduralTex(1024);
    t.anisotropy = gl.capabilities.getMaxAnisotropy();
    return t;
  }, []);
  useEffect(() => () => tex.dispose(), []);
  useFrame((_, delta) => { if (meshRef.current && autoRotate) meshRef.current.rotation.y += delta * 0.035; });
  return (
    <mesh ref={meshRef} castShadow receiveShadow>
      <sphereGeometry args={[2, 128, 128]} />
      <meshStandardMaterial map={tex} roughness={0.92} metalness={0.0} wireframe={wireframe} />
    </mesh>
  );
};

// ─── Atmospheric haze ─────────────────────────────────────────────────────────
const AtmoRing = () => (
  <mesh scale={[2.12, 2.12, 2.12]}>
    <sphereGeometry args={[1, 48, 48]} />
    <meshBasicMaterial color="#060d1a" transparent opacity={0.13} side={THREE.BackSide} depthWrite={false} />
  </mesh>
);

// ─── Public component props ───────────────────────────────────────────────────
export interface Moon3DProps {
  /** Compact mode renders at fixed 260px height for home page embedding */
  compact?: boolean;
}

// ─── Main export ──────────────────────────────────────────────────────────────
export default function Moon3D({ compact = false }: Moon3DProps) {
  const [wireframe, setWireframe] = useState(false);
  const [autoRotate, setAutoRotate] = useState(true);
  const [progress, setProgress] = useState(0);
  const [loadedLabel, setLoadedLabel] = useState<string | null>(null);
  const [useFallback, setUseFallback] = useState(false);

  const loading = !useFallback && loadedLabel === null;

  return (
    <View style={[styles.container, compact && styles.containerCompact]}>
      {loading && (
        <View style={styles.loadingOverlay}>
          <ActivityIndicator size="large" color="#00E5FF" />
          <Text style={styles.loadingText}>Loading NASA GLB Model…</Text>
          {progress > 0 && progress < 100 && (
            <View style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${progress}%` as any }]} />
            </View>
          )}
        </View>
      )}

      <Canvas
        camera={{ position: [0, 1.0, 6.5], fov: 40 }}
        style={{ width: '100%', height: '100%' }}
        shadows
        gl={{ antialias: true, alpha: false, powerPreference: 'high-performance' }}
      >
        {/* Astronomical lighting */}
        <ambientLight intensity={0.07} />
        <directionalLight position={[9, 4, 7]} intensity={2.8} color="#fff5e8" castShadow shadow-mapSize={[2048, 2048]} />
        <directionalLight position={[-6, -2, -5]} intensity={0.25} color="#2a5070" />
        <pointLight position={[-10, 2, -10]} intensity={0.20} color="#806040" distance={30} />

        <Stars radius={400} depth={100} count={6000} factor={5} saturation={0.15} fade speed={0.3} />

        <Suspense fallback={null}>
          {!useFallback ? (
            <GLBMoon
              wireframe={wireframe}
              autoRotate={autoRotate}
              onProgress={setProgress}
              onLoaded={setLoadedLabel}
              onFallback={() => { setUseFallback(true); setLoadedLabel('Procedural'); }}
            />
          ) : (
            <ProceduralMoon wireframe={wireframe} autoRotate={autoRotate} />
          )}
          <AtmoRing />
        </Suspense>

        <OrbitControls
          enableZoom
          enablePan={false}
          minDistance={3.0}
          maxDistance={20}
          enableDamping
          dampingFactor={0.07}
        />
      </Canvas>

      {/* Controls bar */}
      <View style={styles.controlsBar}>
        <TouchableOpacity style={[styles.btn, autoRotate && styles.btnActive]} onPress={() => setAutoRotate(v => !v)}>
          <Feather name="rotate-cw" size={12} color={autoRotate ? '#00E5FF' : '#8A99AD'} />
          <Text style={[styles.btnText, autoRotate && styles.btnTextActive]}>Rotate</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.btn, wireframe && styles.btnActive]} onPress={() => setWireframe(v => !v)}>
          <Feather name="grid" size={12} color={wireframe ? '#00E5FF' : '#8A99AD'} />
          <Text style={[styles.btnText, wireframe && styles.btnTextActive]}>Wire</Text>
        </TouchableOpacity>
        {loadedLabel && (
          <View style={styles.badge}>
            <Text style={styles.badgeText} numberOfLines={1}>{loadedLabel.toUpperCase()}</Text>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, position: 'relative', backgroundColor: '#030810' },
  containerCompact: { aspectRatio: 16 / 9, width: '100%', borderRadius: 16, overflow: 'hidden' },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 10,
    backgroundColor: 'rgba(3,8,16,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  loadingText: { color: '#8A99AD', fontSize: 12, fontWeight: '600', letterSpacing: 0.5 },
  progressTrack: {
    width: 160, height: 3, borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.1)', overflow: 'hidden',
  },
  progressFill: { height: '100%', backgroundColor: '#00E5FF', borderRadius: 2 },
  controlsBar: {
    position: 'absolute', bottom: 8, left: 8, right: 8,
    flexDirection: 'row', alignItems: 'center', gap: 6, zIndex: 5,
  },
  btn: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: 'rgba(15,23,42,0.82)',
    paddingHorizontal: 10, paddingVertical: 6,
    borderRadius: 6, borderWidth: 1, borderColor: 'rgba(255,255,255,0.10)',
  },
  btnActive: { borderColor: '#00E5FF', backgroundColor: 'rgba(0,229,255,0.15)' },
  btnText: { color: '#8A99AD', fontSize: 11, fontWeight: '600' },
  btnTextActive: { color: '#00E5FF' },
  badge: {
    marginLeft: 'auto', backgroundColor: 'rgba(0,229,255,0.12)',
    paddingHorizontal: 8, paddingVertical: 4, borderRadius: 4,
    borderWidth: 1, borderColor: 'rgba(0,229,255,0.30)',
    maxWidth: 160,
  },
  badgeText: { color: '#00E5FF', fontSize: 10, fontWeight: '700', letterSpacing: 0.8 },
});
