import React, { useRef, useEffect, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import {
    OrbitControls,
    MeshDistortMaterial,
    Text3D,
    Center,
    Float,
    Sparkles,
    Stars,
    Environment,
    MeshTransmissionMaterial,
    Html
} from '@react-three/drei';
import * as THREE from 'three';
import styles from './SuccessAnimation.module.css';

// Exploding Particles System
const ExplodingParticles = () => {
    const particlesRef = useRef();
    const [particles] = useState(() => {
        const temp = [];
        for (let i = 0; i < 1000; i++) {
            const theta = Math.random() * Math.PI * 2;
            const phi = Math.random() * Math.PI;
            const radius = 0.5 + Math.random() * 0.5;

            temp.push({
                position: [
                    Math.sin(phi) * Math.cos(theta) * radius,
                    Math.sin(phi) * Math.sin(theta) * radius,
                    Math.cos(phi) * radius
                ],
                velocity: [
                    Math.sin(phi) * Math.cos(theta) * (2 + Math.random() * 3),
                    Math.sin(phi) * Math.sin(theta) * (2 + Math.random() * 3),
                    Math.cos(phi) * (2 + Math.random() * 3)
                ],
                color: new THREE.Color().setHSL(Math.random(), 1, 0.6),
                size: 0.05 + Math.random() * 0.1,
                life: 1
            });
        }
        return temp;
    });

    useFrame((state, delta) => {
        if (!particlesRef.current) return;

        particles.forEach((particle, i) => {
            const mesh = particlesRef.current.children[i];
            if (mesh && particle.life > 0) {
                mesh.position.x += particle.velocity[0] * delta;
                mesh.position.y += particle.velocity[1] * delta;
                mesh.position.z += particle.velocity[2] * delta;

                particle.velocity[1] -= 2 * delta; // Gravity
                particle.life -= delta * 0.3;

                mesh.scale.setScalar(particle.life * particle.size);
                mesh.material.opacity = particle.life;
            }
        });
    });

    return (
        <group ref={particlesRef}>
            {particles.map((particle, i) => (
                <mesh key={i} position={particle.position}>
                    <sphereGeometry args={[particle.size, 8, 8]} />
                    <meshStandardMaterial
                        color={particle.color}
                        transparent
                        emissive={particle.color}
                        emissiveIntensity={2}
                    />
                </mesh>
            ))}
        </group>
    );
};

// Morphing Crystal
const MorphingCrystal = () => {
    const meshRef = useRef();
    const [hovered, setHovered] = useState(false);

    useFrame((state) => {
        if (!meshRef.current) return;

        meshRef.current.rotation.x = Math.sin(state.clock.elapsedTime * 0.5) * 0.2;
        meshRef.current.rotation.y += 0.01;
        meshRef.current.rotation.z = Math.cos(state.clock.elapsedTime * 0.3) * 0.1;

        const scale = 1 + Math.sin(state.clock.elapsedTime * 2) * 0.1;
        meshRef.current.scale.setScalar(scale);
    });

    return (
        <Float speed={2} rotationIntensity={0.5} floatIntensity={0.5}>
            <mesh
                ref={meshRef}
                onPointerOver={() => setHovered(true)}
                onPointerOut={() => setHovered(false)}
            >
                <octahedronGeometry args={[1.5, 0]} />
                <MeshTransmissionMaterial
                    backside
                    samples={16}
                    resolution={512}
                    transmission={0.95}
                    roughness={0.1}
                    thickness={1.5}
                    ior={1.5}
                    chromaticAberration={0.5}
                    anisotropy={0.5}
                    distortion={0.3}
                    distortionScale={0.5}
                    temporalDistortion={0.2}
                    color={hovered ? "#00ffff" : "#4CAF50"}
                />
            </mesh>
        </Float>
    );
};

// Orbiting Rings
const OrbitingRings = () => {
    const ringsRef = useRef();

    useFrame((state) => {
        if (!ringsRef.current) return;
        ringsRef.current.rotation.x = state.clock.elapsedTime * 0.3;
        ringsRef.current.rotation.y = state.clock.elapsedTime * 0.5;
        ringsRef.current.rotation.z = state.clock.elapsedTime * 0.2;
    });

    return (
        <group ref={ringsRef}>
            {[0, 1, 2, 3].map((i) => (
                <mesh key={i} rotation={[Math.PI / 2 * i, 0, 0]}>
                    <torusGeometry args={[2.5 + i * 0.3, 0.05, 16, 100]} />
                    <meshStandardMaterial
                        color={new THREE.Color().setHSL(i * 0.25, 1, 0.5)}
                        emissive={new THREE.Color().setHSL(i * 0.25, 1, 0.5)}
                        emissiveIntensity={2}
                        transparent
                        opacity={0.6}
                    />
                </mesh>
            ))}
        </group>
    );
};

// Checkmark with Trail Effect
const AnimatedCheckmark = () => {
    const groupRef = useRef();
    const [scale, setScale] = useState(0);

    useFrame((state) => {
        if (!groupRef.current) return;

        if (scale < 1) {
            setScale(Math.min(scale + 0.02, 1));
        }

        groupRef.current.rotation.z = Math.sin(state.clock.elapsedTime * 2) * 0.1;
        groupRef.current.position.y = Math.sin(state.clock.elapsedTime * 3) * 0.2;
    });

    return (
        <group ref={groupRef} scale={scale}>
            {/* Checkmark glow */}
            <mesh position={[0, 0, -0.1]}>
                <ringGeometry args={[0.8, 1.2, 32]} />
                <meshBasicMaterial color="#00ff00" transparent opacity={0.3} />
            </mesh>

            {/* Checkmark */}
            <mesh position={[-0.3, -0.2, 0]}>
                <boxGeometry args={[0.15, 0.6, 0.15]} />
                <meshStandardMaterial
                    color="#ffffff"
                    emissive="#00ff00"
                    emissiveIntensity={3}
                    metalness={0.8}
                    roughness={0.2}
                />
            </mesh>
            <mesh position={[0.2, 0.1, 0]} rotation={[0, 0, Math.PI / 4]}>
                <boxGeometry args={[0.15, 1, 0.15]} />
                <meshStandardMaterial
                    color="#ffffff"
                    emissive="#00ff00"
                    emissiveIntensity={3}
                    metalness={0.8}
                    roughness={0.2}
                />
            </mesh>
        </group>
    );
};

// Energy Waves
const EnergyWaves = () => {
    const wavesRef = useRef();

    useFrame((state) => {
        if (!wavesRef.current) return;

        wavesRef.current.children.forEach((wave, i) => {
            const scale = 1 + Math.sin(state.clock.elapsedTime * 2 - i * 0.5) * 0.5;
            wave.scale.setScalar(scale);
            wave.material.opacity = Math.max(0, 1 - scale * 0.5);
        });
    });

    return (
        <group ref={wavesRef}>
            {[0, 1, 2, 3, 4].map((i) => (
                <mesh key={i} rotation={[Math.PI / 2, 0, 0]}>
                    <ringGeometry args={[1.5, 1.7, 32]} />
                    <meshBasicMaterial
                        color="#00d4ff"
                        transparent
                        side={THREE.DoubleSide}
                    />
                </mesh>
            ))}
        </group>
    );
};

// Main Success Animation Component
const SuccessAnimation = ({ message = "Registration Successful!", onComplete }) => {
    // Random confetti is chosen once per mount, not on every render (Math.random during render is impure).
    const [confetti] = useState(() => Array.from({ length: 50 }, () => ({
        left: `${Math.random() * 100}%`,
        animationDelay: `${Math.random() * 3}s`,
        backgroundColor: `hsl(${Math.random() * 360}, 100%, 50%)`,
    })));
    const [progress, setProgress] = useState(0);
    const [showExplosion, setShowExplosion] = useState(false);

    useEffect(() => {
        // Trigger explosion after 0.5 seconds
        const explosionTimer = setTimeout(() => {
            setShowExplosion(true);
        }, 500);

        // Progress bar animation
        const progressInterval = setInterval(() => {
            setProgress(prev => {
                if (prev >= 100) {
                    clearInterval(progressInterval);
                    return 100;
                }
                return prev + 2;
            });
        }, 100);

        // Auto-complete after 5 seconds
        const timer = setTimeout(() => {
            if (onComplete) onComplete();
        }, 5000);

        return () => {
            clearTimeout(explosionTimer);
            clearTimeout(timer);
            clearInterval(progressInterval);
        };
    }, [onComplete]);

    return (
        <div className={styles.container}>
            {/* 3D Canvas */}
            <div className={styles.canvasWrapper}>
                <Canvas camera={{ position: [0, 0, 8], fov: 75 }}>
                    {/* Lighting */}
                    <ambientLight intensity={0.5} />
                    <pointLight position={[10, 10, 10]} intensity={1} color="#00d4ff" />
                    <pointLight position={[-10, -10, -10]} intensity={0.5} color="#ff00ff" />
                    <spotLight position={[0, 10, 0]} angle={0.3} penumbra={1} intensity={2} color="#ffffff" />

                    {/* Environment */}
                    <Stars radius={100} depth={50} count={5000} factor={4} saturation={0} fade speed={1} />
                    <Sparkles count={200} scale={10} size={2} speed={0.5} />

                    {/* Main Elements */}
                    <MorphingCrystal />
                    <OrbitingRings />
                    <AnimatedCheckmark />
                    <EnergyWaves />
                    {showExplosion && <ExplodingParticles />}

                    {/* Controls */}
                    <OrbitControls
                        enableZoom={false}
                        enablePan={false}
                        autoRotate
                        autoRotateSpeed={0.5}
                        minPolarAngle={Math.PI / 3}
                        maxPolarAngle={Math.PI / 1.5}
                    />
                </Canvas>
            </div>

            {/* Content Overlay */}
            <div className={styles.contentOverlay}>
                <div className={styles.iconWrapper}>
                    <div className={styles.successIcon}>
                        <svg className={styles.checkmark} viewBox="0 0 52 52">
                            <circle className={styles.checkmarkCircle} cx="26" cy="26" r="25" fill="none" />
                            <path className={styles.checkmarkCheck} fill="none" d="M14.1 27.2l7.1 7.2 16.7-16.8" />
                        </svg>
                    </div>
                </div>

                <h1 className={styles.title}>{message}</h1>
                <p className={styles.subtitle}>Welcome to Ory Folks Payroll System</p>

                <div className={styles.features}>
                    <div className={styles.feature}>
                        <span className={styles.featureIcon}>✓</span>
                        <span>Email Verified</span>
                    </div>
                    <div className={styles.feature}>
                        <span className={styles.featureIcon}>✓</span>
                        <span>Account Created</span>
                    </div>
                    <div className={styles.feature}>
                        <span className={styles.featureIcon}>✓</span>
                        <span>Ready to Login</span>
                    </div>
                </div>

                <div className={styles.progressContainer}>
                    <div className={styles.progressBar}>
                        <div
                            className={styles.progressFill}
                            style={{ width: `${progress}%` }}
                        />
                    </div>
                    <p className={styles.progressText}>Redirecting to login...</p>
                </div>
            </div>

            {/* Confetti Effect */}
            <div className={styles.confetti}>
                {confetti.map((style, i) => (
                    <div key={i} className={styles.confettiPiece} style={style} />
                ))}
            </div>
        </div>
    );
};

export default SuccessAnimation;
