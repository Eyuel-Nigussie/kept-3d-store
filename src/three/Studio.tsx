import { useEffect } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

/** Soft studio lighting with no downloads: a generated room for reflections plus a warm key and a cool rim. */
export default function Studio({ envIntensity = 0.85, shadows = true }: { envIntensity?: number; shadows?: boolean }) {
  const { gl, scene } = useThree();
  useEffect(() => {
    const pm = new THREE.PMREMGenerator(gl);
    const env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    scene.environmentIntensity = envIntensity;
    return () => {
      env.dispose();
      pm.dispose();
    };
  }, [gl, scene, envIntensity]);
  return (
    <>
      <directionalLight
        position={[-2.5, 4, 3]}
        intensity={2.2}
        color="#fff1e2"
        castShadow={shadows}
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0004}
      />
      <directionalLight position={[3, 2, -3]} intensity={0.8} color="#cfdcff" />
    </>
  );
}
