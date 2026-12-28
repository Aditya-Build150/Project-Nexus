import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

type Section = "Chat" | "Code" | "Build" | "Research" | "Projects" | "Academy" | "Plugins";
type UpdateScene = (elapsed: number, progress: number) => void;

const cyan = 0x00f0ff;

function makeMaterials() {
  return {
    dark: new THREE.MeshStandardMaterial({ color: 0x151820, metalness: 0.82, roughness: 0.34 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x0a0d12, metalness: 0.2, roughness: 0.16, transparent: true, opacity: 0.84, clearcoat: 1, clearcoatRoughness: 0.08 }),
    silver: new THREE.MeshStandardMaterial({ color: 0x8ea0b5, metalness: 0.88, roughness: 0.28 }),
    glow: new THREE.MeshStandardMaterial({ color: cyan, emissive: 0x00cbd8, emissiveIntensity: 1.4, metalness: 0.25, roughness: 0.22 }),
  };
}

function makeTextTexture(lines: string[], width = 512, height = 320) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "rgba(8,12,18,.96)";
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = "rgba(0,240,255,.42)";
  ctx.lineWidth = 2;
  ctx.strokeRect(4, 4, width - 8, height - 8);
  ctx.font = "17px monospace";
  lines.forEach((line, index) => {
    ctx.fillStyle = index % 3 === 0 ? "#00f0ff" : "#d4e0ed";
    ctx.fillText(line.slice(0, 52), 20, 42 + index * 30);
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function addStudioLights(scene: THREE.Scene) {
  scene.add(new THREE.AmbientLight(0x88aacc, 0.55));
  const key = new THREE.DirectionalLight(0xe6f7ff, 1.35);
  key.position.set(5, 8, 6);
  scene.add(key);
  const rim = new THREE.PointLight(cyan, 2, 24);
  rim.position.set(-4, 2, 4);
  scene.add(rim);
  const back = new THREE.PointLight(0x3a6ea5, 1.1, 20);
  back.position.set(4, -3, -5);
  scene.add(back);
}

function createScene(section: Section, scene: THREE.Scene, camera: THREE.PerspectiveCamera): UpdateScene {
  const mats = makeMaterials();
  const group = new THREE.Group();
  scene.add(group);

  if (section === "Chat") {
    scene.fog = new THREE.FogExp2(0x050608, 0.06);
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(1.15, 1), mats.glass);
    const inner = new THREE.Mesh(new THREE.IcosahedronGeometry(0.58, 1), mats.glow);
    const cage = new THREE.Mesh(new THREE.IcosahedronGeometry(1.48, 1), new THREE.MeshBasicMaterial({ color: cyan, wireframe: true, transparent: true, opacity: 0.22 }));
    group.add(core, inner, cage);
    const ringA = new THREE.Mesh(new THREE.TorusGeometry(2.35, 0.018, 10, 80), mats.silver);
    const ringB = new THREE.Mesh(new THREE.TorusGeometry(3, 0.014, 10, 80), mats.glow);
    ringA.rotation.x = 1.25; ringB.rotation.set(0.65, 0.9, 0);
    group.add(ringA, ringB);
    const nodeGeometry = new THREE.SphereGeometry(0.075, 10, 10);
    for (let i = 0; i < 22; i++) {
      const phi = Math.acos(1 - 2 * (i + 0.5) / 22);
      const theta = Math.PI * (1 + Math.sqrt(5)) * i;
      const radius = 3.15 + (i % 3) * 0.55;
      const position = new THREE.Vector3(radius * Math.sin(phi) * Math.cos(theta), radius * Math.cos(phi) * 0.72, radius * Math.sin(phi) * Math.sin(theta));
      const node = new THREE.Mesh(nodeGeometry, i % 4 === 0 ? mats.glow : mats.silver);
      node.position.copy(position);
      group.add(node);
      const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0, 0), position.clone().multiplyScalar(0.55), position);
      group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve.getPoints(18)), new THREE.LineBasicMaterial({ color: i % 3 === 0 ? cyan : 0x456278, transparent: true, opacity: 0.28 })));
    }
    return (t, p) => {
      const e = 1 - Math.pow(1 - p, 3);
      camera.position.set(Math.sin(t * 0.22) * 1.4, 0.7 - e * 0.3, 9.4 - e * 2.8);
      camera.lookAt(0, 0, 0);
      group.rotation.y = t * 0.2;
      inner.rotation.set(-t * 0.55, t * 0.75, 0);
      inner.scale.setScalar(1 + Math.sin(t * 3) * 0.07);
      ringA.rotation.z = t * 0.32;
      ringB.rotation.z = -t * 0.24;
    };
  }

  if (section === "Code") {
    scene.fog = new THREE.FogExp2(0x050608, 0.052);
    const texture = makeTextTexture([
      'const nexus = new CoreEngine({ mode: "PROD" });',
      'await nexus.mountArchitecture("V4");',
      "export function synthesize(graph: Matrix) {",
      "  return graph.nodes.filter(n => n.active);",
      "}",
      "// compiler: ready",
      'deployCluster({ region: "GLOBAL" });',
    ]);
    const face = new THREE.MeshStandardMaterial({ map: texture || undefined, roughness: 0.22, metalness: 0.25 });
    const blades: THREE.Mesh[] = [];
    const geometry = new THREE.BoxGeometry(3.1, 1.85, 0.06);
    for (let i = 0; i < 6; i++) {
      const x = (i % 2 === 0 ? -1.35 : 1.35) * (1 - i * 0.045);
      const z = (i - 2.5) * 1.05;
      const blade = new THREE.Mesh(geometry, [mats.dark, mats.dark, mats.dark, mats.dark, face, face]);
      blade.userData = { x, y: (i - 2.5) * 0.22, z, start: x * 3.1 };
      blade.position.set(blade.userData.start, blade.userData.y, z);
      group.add(blade); blades.push(blade);
    }
    const grid = new THREE.GridHelper(26, 26, cyan, 0x1c2430);
    grid.position.y = -2.3;
    const gridMaterials = Array.isArray(grid.material) ? grid.material : [grid.material];
    gridMaterials.forEach(material => { material.transparent = true; material.opacity = 0.2; });
    scene.add(grid);
    return (_t, p) => {
      blades.forEach((blade, i) => {
        const local = Math.max(0, Math.min(1, (p - i * 0.07) * 1.65));
        const eased = 1 - Math.pow(1 - local, 3);
        blade.position.x = blade.userData.start + (blade.userData.x - blade.userData.start) * eased;
        blade.rotation.y = (1 - eased) * (i % 2 === 0 ? 0.45 : -0.45);
      });
      const e = 1 - Math.pow(1 - Math.min(1, p * 1.2), 3);
      camera.position.set(-2.3 + e * 3.1, 1.3 - e * 0.5, 10 - e * 2.5);
      camera.lookAt(0, 0, 0);
    };
  }

  if (section === "Build") {
    scene.fog = new THREE.FogExp2(0x050608, 0.05);
    const grid = new THREE.GridHelper(24, 24, cyan, 0x1a202c);
    grid.position.y = -2.2;
    const gridMaterials = Array.isArray(grid.material) ? grid.material : [grid.material];
    gridMaterials.forEach(material => { material.transparent = true; material.opacity = 0.2; });
    scene.add(grid);
    const specs = [
      [4.8, 0.68, 0.34, 0, 1.55, 0, mats.dark],
      [1.3, 2.15, 0.34, -1.75, -0.05, 0, mats.glass],
      [3.25, 1.15, 0.34, 0.75, 0.45, 0, mats.dark],
      [1.5, 0.82, 0.34, -0.12, -0.72, 0, mats.glass],
      [1.5, 0.82, 0.34, 1.62, -0.72, 0, mats.glass],
      [4.8, 0.08, 0.4, 0, 1.95, 0.05, mats.glow],
    ] as const;
    const blocks = specs.map(([w, h, d, x, y, z, material], i) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
      mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry), new THREE.LineBasicMaterial({ color: cyan, transparent: true, opacity: 0.32 })));
      mesh.userData = { x, y, z, sx: (i % 2 === 0 ? -1 : 1) * (4 + i * 0.65), sy: (i - 2.5) * 1.3, sz: -6 - i };
      group.add(mesh);
      return mesh;
    });
    return (_t, p) => {
      blocks.forEach((block, i) => {
        const local = Math.max(0, Math.min(1, (p - i * 0.06) * 1.7));
        const e = 1 - Math.pow(1 - local, 3);
        block.position.set(block.userData.sx + (block.userData.x - block.userData.sx) * e, block.userData.sy + (block.userData.y - block.userData.sy) * e, block.userData.sz + (block.userData.z - block.userData.sz) * e);
        block.rotation.set((1 - e) * 0.7, (1 - e) * -0.8, 0);
      });
      group.rotation.y = Math.sin(_t * 0.32) * 0.13;
      camera.position.set(0.8, 0.7, 9 - (1 - Math.pow(1 - p, 3)) * 1.8);
      camera.lookAt(0, 0.2, 0);
    };
  }

  if (section === "Research") {
    scene.fog = new THREE.FogExp2(0x050608, 0.055);
    const chartTexture = makeTextTexture(["RESEARCH SIGNAL / LIVE", "01  DATA COLLECTION", "02  PATTERN ANALYSIS", "03  VERIFIED INSIGHT"], 512, 256);
    const panelMaterial = new THREE.MeshStandardMaterial({ map: chartTexture || undefined, roughness: 0.25, metalness: 0.15 });
    const panels: THREE.Mesh[] = [];
    for (let i = 0; i < 5; i++) {
      const angle = (i - 2) * 0.34;
      const panel = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.05, 0.05), panelMaterial);
      panel.position.set(Math.sin(angle) * 5, i % 2 === 0 ? 0.5 : -0.15, -Math.cos(angle) * 5 + 3.2);
      panel.lookAt(0, 0, 5);
      group.add(panel); panels.push(panel);
    }
    const bars: THREE.Mesh[] = [];
    for (let i = 0; i < 12; i++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1, 0.2), i % 3 === 0 ? mats.glow : mats.silver);
      bar.position.set((i - 5.5) * 0.44, -1.55, -1.1);
      bar.userData = { height: 0.55 + Math.abs(Math.sin(i * 0.7)) * 1.8 };
      group.add(bar); bars.push(bar);
    }
    return (t, p) => {
      bars.forEach((bar, i) => {
        const local = Math.max(0, Math.min(1, (p - i * 0.03) * 1.8));
        bar.scale.y = Math.max(0.05, bar.userData.height * (1 - Math.pow(1 - local, 3)));
        bar.position.y = -1.55 + bar.scale.y * 0.5;
      });
      panels.forEach((panel, i) => { panel.position.y = (i % 2 === 0 ? 0.5 : -0.15) + Math.sin(t * 1.4 + i) * 0.025; });
      camera.position.set(Math.sin(t * 0.18) * 1, 0.8, 7.5 - p * 1.7);
      camera.lookAt(0, -0.1, -1.1);
    };
  }

  if (section === "Projects") {
    scene.fog = new THREE.FogExp2(0x050608, 0.055);
    const folders: THREE.Group[] = [];
    for (let i = 0; i < 5; i++) {
      const folder = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.5, 0.08), i === 2 ? mats.dark : mats.glass);
      const tab = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.2, 0.09), i % 2 === 0 ? mats.glow : mats.silver);
      tab.position.set(-0.72, 0.82, 0);
      body.add(new THREE.LineSegments(new THREE.EdgesGeometry(body.geometry), new THREE.LineBasicMaterial({ color: cyan, transparent: true, opacity: 0.3 })));
      folder.add(body, tab);
      folder.userData = { x: (i - 2) * 1.05, y: (i - 2) * 0.12, z: -i * 0.62, start: (i - 2) * 3.6 };
      group.add(folder); folders.push(folder);
    }
    return (_t, p) => {
      folders.forEach((folder, i) => {
        const local = Math.max(0, Math.min(1, (p - i * 0.07) * 1.6));
        const e = 1 - Math.pow(1 - local, 3);
        folder.position.set(folder.userData.start + (folder.userData.x - folder.userData.start) * e, folder.userData.y, folder.userData.z);
        folder.rotation.y = -0.32 + e * 0.24;
      });
      camera.position.set(1.4 - p * 1.1, 1.05, 8 - p * 1.7);
      camera.lookAt(0, 0, -1.1);
    };
  }

  scene.fog = new THREE.FogExp2(0x050608, 0.055);
  const sphere = new THREE.Mesh(new THREE.IcosahedronGeometry(1.5, 2), mats.glass);
  const wire = new THREE.Mesh(new THREE.IcosahedronGeometry(1.54, 2), new THREE.MeshBasicMaterial({ color: cyan, wireframe: true, transparent: true, opacity: 0.3 }));
  group.add(sphere, wire);
  const ringA = new THREE.Mesh(new THREE.TorusGeometry(2.5, 0.025, 12, 90), mats.silver);
  const ringB = new THREE.Mesh(new THREE.TorusGeometry(3.1, 0.015, 12, 90), mats.glow);
  ringA.rotation.x = 1.2; ringB.rotation.set(-0.95, 0.75, 0);
  group.add(ringA, ringB);
  const tileGeometry = new THREE.BoxGeometry(0.4, 0.4, 0.4);
  const orbiters = Array.from({ length: 8 }, (_, i) => {
    const orbiter = new THREE.Mesh(tileGeometry, i % 2 === 0 ? mats.dark : mats.glass);
    orbiter.add(new THREE.LineSegments(new THREE.EdgesGeometry(tileGeometry), new THREE.LineBasicMaterial({ color: cyan, transparent: true, opacity: 0.45 })));
    group.add(orbiter);
    return { mesh: orbiter, angle: i / 8 * Math.PI * 2, radius: 3.1 + (i % 2) * 0.45, speed: 0.42 + (i % 3) * 0.12 };
  });
  return (t, p) => {
    sphere.rotation.y = wire.rotation.y = t * 0.23;
    ringA.rotation.z = t * 0.3; ringB.rotation.z = -t * 0.2;
    orbiters.forEach(orbiter => {
      const angle = orbiter.angle + t * orbiter.speed;
      orbiter.mesh.position.set(Math.cos(angle) * orbiter.radius, Math.sin(angle * 1.3) * 0.65, Math.sin(angle) * orbiter.radius);
      orbiter.mesh.rotation.set(t * 0.55, t * 0.4, 0);
    });
    const e = 1 - Math.pow(1 - p, 3);
    camera.position.set(0, 1.25 - e * 0.35, 9.3 - e * 2.4);
    camera.lookAt(0, 0, 0);
  };
}

function disposeScene(scene: THREE.Scene, renderer: THREE.WebGLRenderer) {
  scene.traverse(object => {
    const item = object as THREE.Object3D & { geometry?: THREE.BufferGeometry; material?: THREE.Material | THREE.Material[] };
    item.geometry?.dispose();
    if (item.material) {
      const materials = Array.isArray(item.material) ? item.material : [item.material];
      materials.forEach(material => {
        const textured = material as THREE.Material & Record<string, unknown>;
        Object.values(textured).forEach(value => {
          if (value instanceof THREE.Texture) value.dispose();
        });
        material.dispose();
      });
    }
  });
  renderer.dispose();
}

const details: Record<Section, { number: string; eyebrow: string; tagline: string }> = {
  Chat: { number: "01 / 06", eyebrow: "NEURAL CORE INITIALIZATION", tagline: "Where Intelligence Begins" },
  Code: { number: "02 / 06", eyebrow: "COMPILER ARCHITECTURE", tagline: "Engineer the Future" },
  Build: { number: "03 / 06", eyebrow: "MODULAR ASSEMBLY ENGINE", tagline: "Turn Ideas Into Reality" },
  Research: { number: "04 / 06", eyebrow: "DATA SYNTHESIS MATRIX", tagline: "Explore Beyond What You Know" },
  Projects: { number: "05 / 06", eyebrow: "EXECUTIVE WORKSPACE", tagline: "Your Ideas. Your Progress. Your Workspace." },
  Academy: { number: "06 / 06", eyebrow: "KNOWLEDGE SPHERE", tagline: "Learn. Experiment. Build." },\n  Plugins: { number: "07 / 07", eyebrow: "NEXUS EXTENSION HUB", tagline: "Connect the Tools You Use." },
};

export default function CinematicIntro({ section, onComplete }: { section: Section; onComplete: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [replayKey, setReplayKey] = useState(0);
  const [exiting, setExiting] = useState(false);
  const skipTimer = useRef<number | null>(null);
  useEffect(() => () => { if (skipTimer.current !== null) window.clearTimeout(skipTimer.current); }, []);
  const meta = details[section];

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let renderer: THREE.WebGLRenderer | null = null;
    let scene: THREE.Scene | null = null;
    let frameId = 0;
    let finishTimer = 0;
    let startedAt = 0;
    let pausedAt = 0;
    let pausedTotal = 0;
    let lastRenderedAt = 0;
    let completed = false;
    let update: UpdateScene | null = null;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const mobileDevice = window.matchMedia("(max-width: 760px)").matches;
    const duration = reducedMotion ? 500 : 2200;

    const finish = () => {
      if (completed) return;
      completed = true;
      setExiting(true);
      window.clearTimeout(finishTimer);
      finishTimer = window.setTimeout(onComplete, 250);
    };

    if (!reducedMotion) {
      try {
        renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobileDevice, alpha: false, powerPreference: "low-power", failIfMajorPerformanceCaveat: false });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobileDevice ? 1.25 : 1.6));
        renderer.setSize(window.innerWidth, window.innerHeight, false);
        renderer.setClearColor(0x050608, 1);
        scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(45, window.innerWidth / Math.max(1, window.innerHeight), 0.1, 100);
        camera.position.set(0, 0.8, 9);
        addStudioLights(scene);
        update = createScene(section, scene, camera);

        const resize = () => {
          if (!renderer) return;
          const width = Math.max(1, window.innerWidth);
          const height = Math.max(1, window.innerHeight);
          camera.aspect = width / height;
          camera.updateProjectionMatrix();
          renderer.setSize(width, height, false);
          renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobileDevice ? 1.25 : 1.6));
        };
        const resizeObserver = new ResizeObserver(resize);
        resizeObserver.observe(canvas);
        window.addEventListener("resize", resize);

        const renderFrame = (now: number) => {
          if (completed || document.hidden || !renderer || !scene || !update) return;
          frameId = window.requestAnimationFrame(renderFrame);
          const interval = mobileDevice ? 1000 / 30 : 1000 / 45;
          if (now - lastRenderedAt < interval) return;
          lastRenderedAt = now;
          const elapsed = now - startedAt - pausedTotal;
          const progress = Math.max(0, Math.min(1, elapsed / duration));
          update(elapsed / 1000, progress);
          renderer.render(scene, camera);
          if (elapsed >= duration) finish();
        };

        const visibility = () => {
          if (document.hidden) {
            pausedAt = performance.now();
            window.cancelAnimationFrame(frameId);
          } else if (!completed) {
            if (pausedAt) pausedTotal += performance.now() - pausedAt;
            pausedAt = 0;
            frameId = window.requestAnimationFrame(renderFrame);
          }
        };
        document.addEventListener("visibilitychange", visibility);
        startedAt = performance.now();
        frameId = window.requestAnimationFrame(renderFrame);

        return () => {
          completed = true;
          window.cancelAnimationFrame(frameId);
          window.clearTimeout(finishTimer);
          resizeObserver.disconnect();
          window.removeEventListener("resize", resize);
          document.removeEventListener("visibilitychange", visibility);
          if (scene && renderer) disposeScene(scene, renderer);
        };
      } catch (error) {
        console.warn("Nexus 3D intro unavailable; using the lightweight fallback.", error);
        (renderer as unknown as THREE.WebGLRenderer | null)?.dispose();
        renderer = null;
      }
    }

    finishTimer = window.setTimeout(finish, duration);
    return () => {
      window.clearTimeout(finishTimer);
      if (scene && renderer) disposeScene(scene, renderer);
    };
  }, [section, replayKey, onComplete]);

  return (
    <div className={exiting ? "cinematic-intro is-exiting" : "cinematic-intro"} role="dialog" aria-modal="true" aria-label={section + " workspace introduction"}>
      <canvas ref={canvasRef} className="cinematic-canvas" aria-hidden="true" />
      <div className="cinematic-veil" />
      <div className="cinematic-vignette" />
      <div className="cinematic-topline"><span><i /> PROJECT NEXUS // OS 4.2</span><span>{meta.number}</span></div>
      <div className="cinematic-title">
        <span>{meta.eyebrow}</span>
        <h1>{section}</h1>
        <i />
        <p>{meta.tagline}</p>
      </div>
      <div className="cinematic-controls">
        <span>INITIALIZING MODULE</span>
        <div>
          <button type="button" onClick={() => { setExiting(false); setReplayKey(value => value + 1); }}>Replay</button>
          <button type="button" onClick={finishFromButton}>Skip intro <b>↗</b></button>
        </div>
      </div>
    </div>
  );

  function finishFromButton() {
    setExiting(true);
    if (skipTimer.current !== null) window.clearTimeout(skipTimer.current);
    skipTimer.current = window.setTimeout(onComplete, 250);
  }
}
