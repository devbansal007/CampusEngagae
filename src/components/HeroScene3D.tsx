import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { CampusEvent } from '../utils/campusMath';
import { formatEventDate } from '../utils/campusMath';
import { prefersReducedMotion } from '../utils/haptics';

interface HeroScene3DProps {
  events: CampusEvent[];
}

function detectSoftwareGl(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createEventCardTexture(
  event: CampusEvent | undefined,
  fallbackTitle: string,
  fallbackMeta: string,
  accentHex: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Card base surface
    ctx.fillStyle = '#12182B';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle architectural grid lines
    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    ctx.lineWidth = 1;
    for (let x = 32; x < canvas.width; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvas.height);
      ctx.stroke();
    }
    for (let y = 32; y < canvas.height; y += 48) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
      ctx.stroke();
    }

    // Top accent hairline
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 0, canvas.width, 6);

    // Kicker text
    ctx.fillStyle = accentHex;
    ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
    const categoryText = event ? `${event.category}  ·  ${formatEventDate(event.date)}` : fallbackMeta;
    ctx.fillText(categoryText, 32, 56);

    // Title wrapping
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 28px "Plus Jakarta Sans", sans-serif';
    const rawTitle = event?.title || fallbackTitle;
    const words = rawTitle.split(' ');
    const lines: string[] = [];
    let current = '';
    for (const word of words) {
      const testLine = current ? `${current} ${word}` : word;
      if (ctx.measureText(testLine).width > 440 && current) {
        lines.push(current);
        current = word;
      } else {
        current = testLine;
      }
    }
    if (current) lines.push(current);
    lines.slice(0, 3).forEach((line, i) => {
      ctx.fillText(line, 32, 108 + i * 38);
    });

    // Bottom separator and venue + seat count
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath();
    ctx.moveTo(32, 236);
    ctx.lineTo(480, 236);
    ctx.stroke();

    ctx.fillStyle = '#A5ADC0';
    ctx.font = '500 17px "Manrope", sans-serif';
    const venueText = event?.venue || 'Main Campus Auditorium';
    ctx.fillText(venueText.slice(0, 38), 32, 274);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '600 16px "JetBrains Mono", monospace';
    const seatsText = event ? `${event.availableSeats} seats` : 'Open';
    const textW = ctx.measureText(seatsText).width;
    ctx.fillText(seatsText, 480 - textW, 274);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export default function HeroScene3D({ events }: HeroScene3DProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const eventsRef = useRef<CampusEvent[]>(events);
  eventsRef.current = events;
  const updateCardsRef = useRef<((evs: CampusEvent[]) => void) | null>(null);

  const [webglReady, setWebglReady] = useState(false);
  const [fallbackActive, setFallbackActive] = useState(false);

  useEffect(() => {
    if (events.length > 0 && updateCardsRef.current) {
      updateCardsRef.current(events);
    }
  }, [events]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // Check WebGL availability
    let renderer: THREE.WebGLRenderer;
    const isSoftwareGl = detectSoftwareGl();

    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setFallbackActive(true);
      return;
    }

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 480;

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const canvasEl = renderer.domElement;
    canvasEl.style.width = '100%';
    canvasEl.style.height = '100%';
    canvasEl.style.display = 'block';
    container.innerHTML = '';
    container.appendChild(canvasEl);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x080b16, 0.045);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    const computeCameraZ = (aspect: number) => (aspect < 0.95 ? 11.8 : aspect < 1.25 ? 10.2 : 9.4);
    camera.position.set(0, 0.75, computeCameraZ(width / height));
    camera.lookAt(0, 0, 0);

    // Studio environment map for crisp metallic and glass reflections
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTexture = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTexture;
    pmremGenerator.dispose();

    // Warm/Cool 3-point lighting rig
    const hemiLight = new THREE.HemisphereLight(0x88b4ff, 0x101626, 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1dc, 1.8);
    keyLight.position.set(5, 7, 6);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x42c8f5, 1.35);
    rimLight.position.set(-6, 3, -4);
    scene.add(rimLight);

    const accentPoint = new THREE.PointLight(0x815bff, 2.2, 16, 2);
    accentPoint.position.set(2.4, 1.8, 3.5);
    scene.add(accentPoint);

    // Track disposable resources
    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];
    const textures: THREE.Texture[] = [envTexture];

    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      geometries.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      materials.push(m);
      return m;
    };

    // Master interactive rig
    const masterGroup = new THREE.Group();
    scene.add(masterGroup);

    // Composite 8-part Architectural Campus Nexus Assembly
    const pavilionGroup = new THREE.Group();
    masterGroup.add(pavilionGroup);

    const brushedTitaniumMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xcbd5e1,
        metalness: 0.85,
        roughness: 0.24,
      })
    );
    const darkSlateMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x151a2b,
        metalness: 0.35,
        roughness: 0.65,
      })
    );
    const violetCrystalMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x815bff,
        metalness: 0.1,
        roughness: 0.14,
        transmission: isSoftwareGl ? 0 : 0.72,
        transparent: true,
        opacity: isSoftwareGl ? 0.62 : 0.92,
        ior: 1.52,
        clearcoat: 1.0,
      })
    );
    const cyanEmissiveMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x42c8f5,
        emissive: 0x42c8f5,
        emissiveIntensity: 0.55,
        metalness: 0.4,
        roughness: 0.25,
      })
    );

    // Part 1: Stepped octagonal plinth base
    const basePlinth = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(1.55, 1.75, 0.22, 8)),
      darkSlateMat
    );
    basePlinth.position.y = -1.65;
    pavilionGroup.add(basePlinth);

    // Part 2: Titanium trim collar
    const plinthCollar = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(1.56, 0.035, 12, 48)),
      brushedTitaniumMat
    );
    plinthCollar.rotation.x = Math.PI / 2;
    plinthCollar.position.y = -1.53;
    pavilionGroup.add(plinthCollar);

    // Part 3: Four vertical architectural ribs around core
    const ribGeo = trackGeo(new THREE.BoxGeometry(0.08, 2.2, 0.16));
    for (let i = 0; i < 4; i++) {
      const angle = (i * Math.PI) / 2 + Math.PI / 4;
      const rib = new THREE.Mesh(ribGeo, darkSlateMat);
      rib.position.set(Math.cos(angle) * 1.18, -0.35, Math.sin(angle) * 1.18);
      rib.rotation.y = -angle;
      pavilionGroup.add(rib);
    }

    // Part 4: Central faceted prism core
    const corePrism = new THREE.Mesh(
      trackGeo(new THREE.OctahedronGeometry(0.82, 0)),
      violetCrystalMat
    );
    corePrism.position.y = 0.05;
    pavilionGroup.add(corePrism);

    // Part 5: Inner wireframe datum cage
    const innerCage = new THREE.Mesh(
      trackGeo(new THREE.IcosahedronGeometry(1.06, 0)),
      trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x42c8f5,
          wireframe: true,
          metalness: 0.6,
          roughness: 0.3,
        })
      )
    );
    innerCage.position.y = 0.05;
    pavilionGroup.add(innerCage);

    // Part 6 & 7: Tilted precision orbital rings
    const outerRing = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(2.15, 0.03, 16, 80)),
      brushedTitaniumMat
    );
    outerRing.rotation.set(Math.PI / 3.2, Math.PI / 7, 0);
    pavilionGroup.add(outerRing);

    const innerRing = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(1.78, 0.02, 14, 72)),
      cyanEmissiveMat
    );
    innerRing.rotation.set(-Math.PI / 3.5, Math.PI / 5, 0);
    pavilionGroup.add(innerRing);

    // Part 8: Crown beacon ring
    const crownRing = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.65, 0.025, 12, 36)),
      brushedTitaniumMat
    );
    crownRing.rotation.x = Math.PI / 2;
    crownRing.position.y = 1.25;
    pavilionGroup.add(crownRing);

    // Floating 3D Event Cards (3 layered composite groups with procedural CanvasTextures)
    const cardConfigs = [
      {
        pos: new THREE.Vector3(-1.95, 0.82, 1.05),
        rot: new THREE.Euler(0.06, 0.32, -0.04),
        accent: '#815BFF',
        fallbackTitle: 'AetherHack 2026: Applied AI',
        fallbackMeta: 'Hackathons  ·  Upcoming',
      },
      {
        pos: new THREE.Vector3(1.98, 0.42, 0.85),
        rot: new THREE.Euler(-0.04, -0.34, 0.03),
        accent: '#42C8F5',
        fallbackTitle: 'Autonomous Rover & Kinematics Expo',
        fallbackMeta: 'Technical  ·  Engineering Lab',
      },
      {
        pos: new THREE.Vector3(0.22, -1.22, 1.65),
        rot: new THREE.Euler(-0.12, -0.08, 0.02),
        accent: '#815BFF',
        fallbackTitle: 'Solstice Amphitheater Cultural Night',
        fallbackMeta: 'Cultural  ·  Open Terrace',
      },
    ];

    const floatingCards: {
      group: THREE.Group;
      basePos: THREE.Vector3;
      phase: number;
      faceMat: THREE.MeshStandardMaterial;
      cfg: (typeof cardConfigs)[number];
    }[] = [];
    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    cardConfigs.forEach((cfg, idx) => {
      const cardGroup = new THREE.Group();
      cardGroup.position.copy(cfg.pos);
      cardGroup.rotation.copy(cfg.rot);

      const ev = eventsRef.current[idx];
      const tex = createEventCardTexture(ev, cfg.fallbackTitle, cfg.fallbackMeta, cfg.accent);
      tex.anisotropy = maxAniso;
      textures.push(tex);

      // Backing metallic bezel plate
      const bezelMesh = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(2.05, 1.3, 0.06)),
        darkSlateMat
      );
      cardGroup.add(bezelMesh);

      // Anodized rim trim
      const rimPlate = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(2.09, 1.34, 0.03)),
        brushedTitaniumMat
      );
      rimPlate.position.z = -0.02;
      cardGroup.add(rimPlate);

      // Front textured face
      const faceMat = trackMat(
        new THREE.MeshStandardMaterial({
          map: tex,
          color: 0xffffff,
          roughness: 0.35,
          metalness: 0.1,
        })
      );
      const faceMesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.96, 1.2)), faceMat);
      faceMesh.position.z = 0.034;
      cardGroup.add(faceMesh);

      masterGroup.add(cardGroup);
      floatingCards.push({
        group: cardGroup,
        basePos: cfg.pos.clone(),
        phase: idx * 2.1,
        faceMat,
        cfg,
      });
    });

    updateCardsRef.current = (nextEvents: CampusEvent[]) => {
      floatingCards.forEach((entry, idx) => {
        const nextEv = nextEvents[idx];
        if (!nextEv) return;
        const nextTex = createEventCardTexture(
          nextEv,
          entry.cfg.fallbackTitle,
          entry.cfg.fallbackMeta,
          entry.cfg.accent
        );
        nextTex.anisotropy = maxAniso;
        textures.push(nextTex);
        if (entry.faceMat.map) entry.faceMat.map.dispose();
        entry.faceMat.map = nextTex;
        entry.faceMat.needsUpdate = true;
      });
      renderer.render(scene, camera);
    };

    // Subtle InstancedMesh particle constellation
    const nodeCount = 48;
    const nodeGeo = trackGeo(new THREE.OctahedronGeometry(0.045, 0));
    const nodeMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x42c8f5,
        emissive: 0x815bff,
        emissiveIntensity: 0.4,
        roughness: 0.3,
        metalness: 0.5,
      })
    );
    const nodeMesh = new THREE.InstancedMesh(nodeGeo, nodeMat, nodeCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < nodeCount; i++) {
      const radius = 2.8 + (i % 5) * 0.55;
      const theta = (i / nodeCount) * Math.PI * 2;
      const y = ((i % 7) - 3) * 0.62;
      dummy.position.set(Math.cos(theta) * radius, y, Math.sin(theta) * radius * 0.7 - 0.8);
      const scale = 0.65 + (i % 4) * 0.25;
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      nodeMesh.setMatrixAt(i, dummy.matrix);
    }
    nodeMesh.instanceMatrix.needsUpdate = true;
    nodeMesh.computeBoundingSphere();
    masterGroup.add(nodeMesh);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Pointer parallax state
    const pointer = { targetX: 0, targetY: 0, curX: 0, curY: 0 };
    const onPointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
      pointer.targetX = THREE.MathUtils.clamp(nx, -1, 1);
      pointer.targetY = THREE.MathUtils.clamp(ny, -1, 1);
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 640;
      const h = container.clientHeight || 480;
      const aspect = w / h;
      camera.aspect = aspect;
      camera.position.z = computeCameraZ(aspect);
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setFallbackActive(true);
    };
    canvasEl.addEventListener('webglcontextlost', onContextLost);

    let disposed = false;
    let frameId = 0;
    const startTimeMs = performance.now();
    let lastTimeMs = startTimeMs;
    const reduced = prefersReducedMotion();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function updateScene(delta: number, elapsed: number) {
      pointer.curX = THREE.MathUtils.damp(pointer.curX, pointer.targetX, 4.5, delta);
      pointer.curY = THREE.MathUtils.damp(pointer.curY, pointer.targetY, 4.5, delta);

      masterGroup.rotation.y = pointer.curX * 0.24 + elapsed * 0.08;
      masterGroup.rotation.x = pointer.curY * 0.12;

      corePrism.rotation.y += delta * 0.45;
      corePrism.rotation.z = Math.sin(elapsed * 0.7) * 0.18;
      innerCage.rotation.y -= delta * 0.22;
      outerRing.rotation.z += delta * 0.18;
      innerRing.rotation.z -= delta * 0.25;

      for (const card of floatingCards) {
        card.group.position.y = card.basePos.y + Math.sin(elapsed * 1.15 + card.phase) * 0.12;
      }
    }

    function tick() {
      if (disposed) return;
      const nowMs = performance.now();
      const delta = Math.min((nowMs - lastTimeMs) / 1000, 0.1);
      lastTimeMs = nowMs;
      const elapsed = (nowMs - startTimeMs) / 1000;
      updateScene(delta, elapsed);
      renderer.render(scene, camera);
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    // Initial render
    renderer.render(scene, camera);
    setWebglReady(true);

    if (!reduced) {
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    return () => {
      disposed = true;
      updateCardsRef.current = null;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('resize', onResize);
      canvasEl.removeEventListener('webglcontextlost', onContextLost);
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
      renderer.dispose();
    };
  }, []);

  if (fallbackActive) {
    return (
      <div
        data-testid="hero-3d-fallback"
        className="relative flex h-full w-full items-center justify-center rounded-xl border border-white/[0.09] bg-[#101626] p-8"
      >
        <div className="space-y-4 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-lg border border-[#815BFF]/40 bg-[#151A2B]">
            <div className="h-6 w-6 rotate-45 border-2 border-[#42C8F5]" />
          </div>
          <p className="font-display text-lg font-semibold text-white">Campus Event Nexus</p>
          <p className="max-w-xs text-sm text-[#A5ADC0]">
            Real-time discovery across hackathons, cultural showcases, labs, and campus forums.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-full w-full overflow-hidden rounded-xl border border-white/[0.09] bg-[#0B1020]">
      <div
        ref={mountRef}
        data-testid="hero-3d-canvas"
        data-webgl-ready={webglReady ? 'true' : 'false'}
        className="h-full w-full"
        aria-label="Interactive 3D Campus Event Pavilion"
      />
      <div className="pointer-events-none absolute bottom-3 left-4 right-4 flex items-center justify-between text-xs text-[#A5ADC0]">
        <span>Move pointer to inspect spatial depth</span>
        <span className="font-mono-tabular">{events.length} Active Events</span>
      </div>
    </div>
  );
}
