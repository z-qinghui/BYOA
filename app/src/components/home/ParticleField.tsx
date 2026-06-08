import { useRef, useMemo } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import * as THREE from 'three'

const PARTICLE_COUNT = 500

function Particles() {
  const meshRef = useRef<THREE.Points>(null)
  const { positions, opacities, sizes, randoms } = useMemo(() => {
    const positions = new Float32Array(PARTICLE_COUNT * 3)
    const opacities = new Float32Array(PARTICLE_COUNT)
    const sizes = new Float32Array(PARTICLE_COUNT)
    const randoms = new Float32Array(PARTICLE_COUNT)

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 20
      positions[i * 3 + 1] = (Math.random() - 0.5) * 20
      positions[i * 3 + 2] = (Math.random() - 0.5) * 10
      opacities[i] = Math.random() * 0.5 + 0.2
      sizes[i] = Math.random() * 2 + 1
      randoms[i] = Math.random() * Math.PI * 2
    }

    return { positions, opacities, sizes, randoms }
  }, [])

  const shaderMaterial = useMemo(() => {
    return new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uMouse: { value: new THREE.Vector2(0, 0) },
        uColor: { value: new THREE.Color('#38F8FF') },
      },
      vertexShader: `
        attribute float opacity;
        attribute float size;
        attribute float random;
        varying float vOpacity;
        uniform float uTime;
        uniform vec2 uMouse;

        void main() {
          vOpacity = opacity;
          vec3 pos = position;
          
          // Gentle floating motion
          pos.x += sin(uTime * 0.3 + random) * 0.1;
          pos.y += cos(uTime * 0.2 + random) * 0.08;
          
          // Mouse parallax (subtle)
          pos.x += uMouse.x * 0.02 * (pos.z + 5.0);
          pos.y += uMouse.y * 0.02 * (pos.z + 5.0);
          
          vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
          gl_PointSize = size * (10.0 / -mvPosition.z);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        varying float vOpacity;

        void main() {
          float dist = length(gl_PointCoord - vec2(0.5));
          if (dist > 0.5) discard;
          float alpha = smoothstep(0.5, 0.1, dist) * vOpacity;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
    })
  }, [])

  useFrame((state) => {
    if (shaderMaterial) {
      shaderMaterial.uniforms.uTime.value = state.clock.elapsedTime
      const mx = (state.pointer.x * state.viewport.width) / 2
      const my = (state.pointer.y * state.viewport.height) / 2
      shaderMaterial.uniforms.uMouse.value.lerp(
        new THREE.Vector2(mx, my),
        0.05
      )
    }
  })

  return (
    <points ref={meshRef} material={shaderMaterial}>
      <bufferGeometry>
        <bufferAttribute
          attach="attributes-position"
          args={[positions, 3]}
          count={PARTICLE_COUNT}
        />
        <bufferAttribute
          attach="attributes-opacity"
          args={[opacities, 1]}
          count={PARTICLE_COUNT}
        />
        <bufferAttribute
          attach="attributes-size"
          args={[sizes, 1]}
          count={PARTICLE_COUNT}
        />
        <bufferAttribute
          attach="attributes-random"
          args={[randoms, 1]}
          count={PARTICLE_COUNT}
        />
      </bufferGeometry>
    </points>
  )
}

export default function ParticleField() {
  return (
    <div
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        width: '100%',
        height: '100%',
        zIndex: 0,
      }}
    >
      <Canvas
        camera={{ position: [0, 0, 5], fov: 75 }}
        gl={{ alpha: true, antialias: false }}
        style={{ background: 'transparent' }}
      >
        <Particles />
      </Canvas>
    </div>
  )
}
