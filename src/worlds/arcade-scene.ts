import {
  BufferGeometry, CircleGeometry, Color, Float32BufferAttribute, Fog, LineBasicMaterial, LineSegments, Mesh,
  PerspectiveCamera, PlaneGeometry, Points, PointsMaterial, Scene, ShaderMaterial, WebGLRenderer, MeshBasicMaterial,
} from 'three';

export type ArcadeOptions = { reducedMotion: boolean };
export type ArcadeStop = () => void;

const STEP = 2; // grid spacing along z; the grid scrolls by one step and loops

function gridGeometry(): BufferGeometry {
  const pts: number[] = [];
  for (let z = 4; z >= -120; z -= STEP) pts.push(-80, 0, z, 80, 0, z);
  for (let x = -78; x <= 78; x += 4) pts.push(x, 0, 6, x, 0, -120);
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pts, 3));
  return g;
}

function starGeometry(count: number): BufferGeometry {
  const pts: number[] = [];
  for (let i = 0; i < count; i++) pts.push((Math.random() - 0.5) * 260, 6 + Math.random() * 70, -60 - Math.random() * 80);
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pts, 3));
  return g;
}

/** Low-poly ridge on each side of the road, drawn as a wireframe. */
function mountains(side: 1 | -1, color: string): Mesh {
  const geo = new PlaneGeometry(70, 50, 14, 10);
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const edge = Math.max(0, (Math.abs(x) - 4) / 31); // flat near the road, tall at the far edge
    pos.setZ(i, edge * (6 + Math.random() * 9));
  }
  geo.computeVertexNormals();
  const mesh = new Mesh(geo, new MeshBasicMaterial({ color, wireframe: true, transparent: true, opacity: 0.55 }));
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(side * 48, 0, -70);
  return mesh;
}

const SUN_SHADER = {
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    varying vec2 vUv;
    void main() {
      float y = vUv.y;
      // horizontal cut-out stripes that widen toward the bottom of the sun
      float band = fract(y * 14.0);
      float gap = mix(0.42, 0.0, smoothstep(0.0, 0.55, y));
      if (y < 0.55 && band < gap) discard;
      vec3 top = vec3(1.0, 0.86, 0.25);
      vec3 bottom = vec3(1.0, 0.17, 0.62);
      gl_FragColor = vec4(mix(bottom, top, y), 1.0);
    }`,
};

/**
 * Starts the synthwave scene inside `container` (REFORM's own shadow DOM).
 * Pauses while the tab is hidden; draws a single still frame under reduced motion.
 */
export function startArcade(container: HTMLElement, opts: ArcadeOptions): ArcadeStop {
  const view = container.ownerDocument.defaultView!;
  const renderer = new WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(view.devicePixelRatio || 1, 1.5));
  const canvas = renderer.domElement;
  canvas.style.cssText = 'display:block;width:100%;height:100%';
  container.append(canvas);

  const scene = new Scene();
  scene.background = new Color('#0b0221');
  scene.fog = new Fog('#0b0221', 30, 115);

  const camera = new PerspectiveCamera(62, 1, 0.1, 300);
  camera.position.set(0, 2.4, 9);
  camera.lookAt(0, 4, -60);

  const grid = new LineSegments(gridGeometry(), new LineBasicMaterial({ color: '#ff2bd6', transparent: true, opacity: 0.85 }));
  const sun = new Mesh(new CircleGeometry(22, 64), new ShaderMaterial(SUN_SHADER));
  sun.position.set(0, 12, -110);
  const stars = new Points(starGeometry(700), new PointsMaterial({ color: '#cfe8ff', size: 0.45, sizeAttenuation: true, transparent: true, opacity: 0.9 }));
  const left = mountains(-1, '#2ef2ff');
  const right = mountains(1, '#2ef2ff');
  scene.add(sun, stars, grid, left, right);

  const resize = () => {
    const w = view.innerWidth;
    const h = view.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  resize();
  view.addEventListener('resize', resize);

  let frame = 0;
  let last = performance.now();
  let t = 0;
  const tick = (now: number) => {
    frame = view.requestAnimationFrame(tick);
    if (container.ownerDocument.hidden) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    t += dt;
    grid.position.z = (t * 6) % STEP;
    stars.rotation.z = Math.sin(t * 0.05) * 0.02;
    sun.position.y = 12 + Math.sin(t * 0.4) * 0.4;
    renderer.render(scene, camera);
  };
  if (opts.reducedMotion) renderer.render(scene, camera);
  else frame = view.requestAnimationFrame(tick);

  return () => {
    view.cancelAnimationFrame(frame);
    view.removeEventListener('resize', resize);
    scene.traverse((o) => {
      const obj = o as Mesh;
      obj.geometry?.dispose();
      const m = obj.material;
      if (Array.isArray(m)) m.forEach((x) => x.dispose());
      else m?.dispose();
    });
    renderer.dispose();
    canvas.remove();
  };
}
