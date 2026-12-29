import { Canvas } from "@react-three/fiber";
import { Html, Line, OrbitControls } from "@react-three/drei";
import { useEffect, useRef } from "react";
import * as THREE from "three";

export interface Scene3DProps {
  nodes: Array<{ id: string; label: string; broken: boolean }>;
  onNodeClick: (id: string) => void;
  onContextLost: () => void;
}

const GAP = 4.2;

function Platform({ x, label, broken, onClick }: { x: number; label: string; broken: boolean; onClick: () => void }) {
  const color = broken ? "#134e4a" : "#1a2540";
  const edge = broken ? "#5eead4" : "#f87171";
  return (
    <group position={[x, 0, 0]} onClick={onClick}>
      <mesh>
        <boxGeometry args={[3.4, 0.5, 3]} />
        <meshStandardMaterial color={color} roughness={0.6} metalness={0.2} />
      </mesh>
      {/* attack marker: red pulse orb above unprotected platforms */}
      {!broken && (
        <mesh position={[0, 1.2, 0]}>
          <sphereGeometry args={[0.32, 24, 24]} />
          <meshStandardMaterial color="#f87171" emissive="#f87171" emissiveIntensity={0.6} />
        </mesh>
      )}
      {/* defense shield: teal ring above protected platforms */}
      {broken && (
        <mesh position={[0, 1.2, 0]} rotation={[Math.PI / 2.4, 0, 0]}>
          <torusGeometry args={[0.55, 0.08, 12, 40]} />
          <meshStandardMaterial color="#5eead4" emissive="#5eead4" emissiveIntensity={0.7} />
        </mesh>
      )}
      <Html position={[0, -0.9, 0]} center distanceFactor={9} zIndexRange={[10, 0]}>
        <div style={{
          color: "#e6edf7", fontSize: 13, fontWeight: 600, whiteSpace: "nowrap",
          textShadow: "0 1px 4px rgba(0,0,0,.9)", pointerEvents: "none", userSelect: "none",
        }}>{label}</div>
      </Html>
      <mesh position={[0, 0.28, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.45, 1.55, 40]} />
        <meshBasicMaterial color={edge} transparent opacity={0.8} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

export default function Scene3D({ nodes, onNodeClick, onContextLost }: Scene3DProps) {
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const canvas = wrapRef.current?.querySelector("canvas");
    if (!canvas) return;
    const onLost = (e: Event) => { e.preventDefault(); onContextLost(); };
    canvas.addEventListener("webglcontextlost", onLost);
    return () => canvas.removeEventListener("webglcontextlost", onLost);
  }, [onContextLost]);

  const points = nodes.map((_, i) => new THREE.Vector3(i * GAP - ((nodes.length - 1) * GAP) / 2, 0.9, 0));

  return (
    <div ref={wrapRef} className="h-[420px] w-full overflow-hidden rounded-xl border border-[var(--line)]">
      <Canvas camera={{ position: [0, 7.5, 18], fov: 46 }} dpr={[1, 1.5]}>
        <ambientLight intensity={0.7} />
        <directionalLight position={[6, 10, 6]} intensity={1.1} />
        <group>
          {nodes.map((n, i) => (
            <Platform key={n.id} x={i * GAP - ((nodes.length - 1) * GAP) / 2} label={n.label} broken={n.broken}
              onClick={() => onNodeClick(n.id)} />
          ))}
          <Line points={points} color="#f87171" lineWidth={1.6} dashed={!nodes.some(n => !n.broken)} dashSize={0.4} gapSize={0.25} />
        </group>
        <OrbitControls enableDamping minDistance={8} maxDistance={30} maxPolarAngle={Math.PI / 2.05} />
      </Canvas>
    </div>
  );
}
