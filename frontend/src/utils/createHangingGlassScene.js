import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { acquireHeicPreview, isHeicReference } from "./heicPreview";
import { shatterGlass } from "./glassShatter";

const pane = { width: 2.7, height: 3.5, depth: .23 };
const offsets = [0, 1, -1, 2, -2];
const motionRate = .87;

function roundedRectangle(width, height, radius, path = new THREE.Shape()) {
  const x = -width / 2;
  const y = -height / 2;
  path.moveTo(x + radius, y);
  path.lineTo(x + width - radius, y);
  path.quadraticCurveTo(x + width, y, x + width, y + radius);
  path.lineTo(x + width, y + height - radius);
  path.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  path.lineTo(x + radius, y + height);
  path.quadraticCurveTo(x, y + height, x, y + height - radius);
  path.lineTo(x, y + radius);
  path.quadraticCurveTo(x, y, x + radius, y);
  return path;
}

function readPhoto(source) {
  const image = new Image();
  image.decoding = "async";
  image.src = source;
  return image.decode().then(() => image);
}

function photoTexture(image) {
  const size = Math.min(1, 1280 / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.naturalWidth * size));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * size));
  canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const ratio = canvas.width / canvas.height;
  const paneRatio = pane.width / pane.height;
  texture.repeat.set(Math.min(1, paneRatio / ratio), Math.min(1, ratio / paneRatio));
  texture.offset.set((1 - texture.repeat.x) / 2, (1 - texture.repeat.y) / 2);
  return texture;
}

export default function createHangingGlassScene(canvas, photos, { onReady, onIndex, onFailure }) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xfff6e9, 10, 25);
  const camera = new THREE.PerspectiveCamera(45, 1, .1, 50);
  const studio = new RoomEnvironment();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const environment = pmrem.fromScene(studio, .05);
  scene.environment = environment.texture;
  studio.dispose();
  pmrem.dispose();
  scene.add(new THREE.HemisphereLight(0xffffff, 0xc1cfdf, 1.6));
  const softbox = new THREE.DirectionalLight(0xffffff, 1.8);
  softbox.position.set(-4, 5, 6);
  scene.add(softbox);

  const objects = [];
  const keep = (object) => { objects.push(object); return object; };
  const width = pane.width + .29;
  const height = pane.height + .29;
  const ringShape = roundedRectangle(width, height, .16);
  ringShape.holes.push(roundedRectangle(pane.width, pane.height, .055, new THREE.Path()));
  const frameGeometry = keep(new THREE.ExtrudeGeometry(ringShape, {
    depth: pane.depth, bevelSize: .034, bevelThickness: .034, bevelSegments: 3, curveSegments: 8,
  }));
  frameGeometry.translate(0, 0, -pane.depth / 2);
  const frameMaterial = keep(new THREE.MeshPhysicalMaterial({
    color: 0xffffff, roughness: .11, clearcoat: 1, transparent: true, opacity: .43, depthWrite: false,
  }));
  const edgeGeometry = keep(new THREE.EdgesGeometry(frameGeometry, 28));
  const edgeMaterial = keep(new THREE.LineBasicMaterial({ color: 0xfafaff, transparent: true, opacity: .65 }));
  const photoGeometry = keep(new THREE.PlaneGeometry(pane.width, pane.height));
  const clampGeometry = keep(new THREE.BoxGeometry(.19, .21, .31));
  const clampMaterial = keep(new THREE.MeshStandardMaterial({ color: 0xe6e9ea, metalness: .5, roughness: .31 }));
  const wireMaterial = keep(new THREE.LineBasicMaterial({ color: 0x6e8295, transparent: true, opacity: .37 }));
  const frames = offsets.slice(0, Math.min(photos.length, offsets.length)).map(() => {
    const group = new THREE.Group();
    group.visible = false;
    const rim = new THREE.Mesh(frameGeometry, frameMaterial);
    rim.renderOrder = 2;
    const shine = new THREE.LineSegments(edgeGeometry, edgeMaterial);
    shine.renderOrder = 3;
    const material = keep(new THREE.MeshBasicMaterial({ alphaTest: .05, toneMapped: false }));
    const photo = new THREE.Mesh(photoGeometry, material);
    group.add(photo, rim, shine);
    for (const x of [-pane.width * .32, pane.width * .32]) {
      const clamp = new THREE.Mesh(clampGeometry, clampMaterial);
      clamp.position.set(x, height / 2, 0);
      const wire = keep(new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(x, height / 2 + .08, 0), new THREE.Vector3(x, 22, -.15),
      ]));
      group.add(clamp, new THREE.Line(wire, wireMaterial));
    }
    scene.add(group);
    return { group, photo, material, index: -1, offset: 0 };
  });

  const textures = new Map();
  const disposedTextures = new WeakSet();
  const disposeTexture = (texture) => {
    if (!texture || disposedTextures.has(texture)) return;
    disposedTextures.add(texture);
    texture.dispose();
  };
  const wrap = (index) => (index + photos.length) % photos.length;
  const pointer = new THREE.Vector2();
  const ray = new THREE.Raycaster();
  let active = 0;
  let impact = null;
  let alive = true;
  let ready = false;
  let raf = 0;
  let clock = 0;
  let last = 0;
  let auto = false;
  let nextAuto = 3.5;
  let inView = true;
  let aspect = 1;
  let drag = 0;

  function loadTexture(index) {
    if (textures.has(index)) return textures.get(index);
    const src = photos[index].src;
    const request = readPhoto(src).catch(async (error) => {
      if (!alive || !isHeicReference(src)) throw error;
      const preview = acquireHeicPreview(src);
      try { return await readPhoto(await preview.url); }
      finally { preview.release(); }
    }).then((image) => alive ? photoTexture(image) : null).catch(() => null)
      .then((texture) => {
        if (!alive && texture) disposeTexture(texture);
        return texture;
      });
    textures.set(index, request);
    return request;
  }

  function setTheme(theme = {}) {
    if (theme.page) scene.fog.color.set(theme.page);
    if (theme.surface) frameMaterial.color.set(theme.surface);
    if (theme.border) clampMaterial.color.set(theme.border);
    if (theme.selection) wireMaterial.color.set(theme.selection);
  }

  function place(index, immediately = false) {
    active = wrap(index);
    const wanted = frames.map((_, order) => wrap(active + offsets[order]));
    const spare = frames.filter((frame) => !wanted.includes(frame.index));
    wanted.forEach((photoIndex, order) => {
      const frame = frames.find((candidate) => candidate.index === photoIndex) || spare.shift();
      frame.offset = offsets[order];
      if (frame.index === photoIndex) return;
      frame.index = photoIndex;
      frame.group.position.x = frame.offset * (immediately ? 2.85 : 3.4);
      frame.group.visible = false;
      loadTexture(photoIndex).then((texture) => {
        if (!alive || frame.index !== photoIndex || !texture) return;
        frame.material.map = texture;
        frame.material.needsUpdate = true;
        frame.group.visible = true;
        if (!ready && photoIndex === active) {
          ready = true;
          onReady();
        }
      });
    });
    const requested = active;
    loadTexture(requested).then((texture) => { if (alive && requested === active && !texture) onFailure(); });
    onIndex(active);
  }

  function removeImpact() {
    if (!impact) return;
    scene.remove(impact.group);
    impact.group.traverse((part) => part.geometry?.dispose());
    disposeTexture(impact.face.map);
    impact.face.dispose();
    impact.crack.material.dispose();
    impact = null;
  }

  function strike(frame = frames.find((item) => item.index === active), uv = { x: .5, y: .52 }) {
    if (impact || photos.length < 2) return;
    if (!frame?.group.visible) {
      place(active + 1);
      return;
    }
    const group = new THREE.Group();
    group.position.copy(frame.group.position);
    group.rotation.copy(frame.group.rotation);
    group.scale.copy(frame.group.scale);
    const texture = frame.material.map;
    const face = new THREE.MeshBasicMaterial({ map: texture, toneMapped: false, transparent: true });
    const lines = [];
    const point = ([x, y]) => new THREE.Vector3((x / 100 - .5) * pane.width, (.5 - y / 100) * pane.height, .16);
    const pieces = shatterGlass(uv.x * 100, (1 - uv.y) * 100, Math.floor(clock * 1000)).map((shard) => {
      const corners = shard.points.map(point);
      corners.forEach((vertex, index) => lines.push(vertex, corners[(index + 1) % corners.length]));
      const shape = new THREE.Shape(corners.map(({ x, y }) => new THREE.Vector2(x, y)));
      const geometry = new THREE.ShapeGeometry(shape);
      const positions = geometry.attributes.position;
      const uv = geometry.attributes.uv;
      for (let index = 0; index < uv.count; index++) {
        uv.setXY(index, positions.getX(index) / pane.width + .5, positions.getY(index) / pane.height + .5);
      }
      geometry.translate(0, 0, .15);
      const mesh = new THREE.Mesh(geometry, face);
      mesh.visible = false;
      mesh.renderOrder = 5;
      group.add(mesh);
      return { mesh, x: shard.x / 34, y: shard.y / 32, angle: shard.angle * Math.PI / 180 };
    });
    const crack = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(lines),
      new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0 }));
    crack.renderOrder = 6;
    group.add(crack);
    scene.add(group);
    impact = { group, face, crack, pieces, time: clock, next: wrap(frame.index + 1), changed: false };
  }

  function render(now) {
    raf = 0;
    if (!alive || !inView || document.hidden) return;
    const delta = Math.min(.05, (now - last) / 1000);
    last = now;
    clock += delta;
    const motionTime = clock * motionRate;
    const damp = (value, target) => THREE.MathUtils.damp(value, target, 7, delta * motionRate);
    const spacing = aspect < .8 ? 2.23 : 2.65;
    frames.forEach(({ group, offset }, index) => {
      const distance = Math.abs(offset);
      group.position.x = damp(group.position.x, offset * spacing + drag * .018);
      group.position.y = damp(group.position.y, distance * .24 + Math.sin(motionTime * .85 + index) * .048);
      group.position.z = damp(group.position.z, -distance * 1.7);
      group.rotation.y = damp(group.rotation.y, -offset * .24 + Math.sin(motionTime * .75 + index) * .032);
      group.rotation.z = Math.sin(motionTime * .9 + index) * .021;
      group.scale.setScalar(damp(group.scale.x, 1 - distance * .11));
    });
    if (impact) {
      const elapsed = (clock - impact.time) * motionRate;
      const burst = Math.max(0, (elapsed - .24) / 1.28);
      impact.crack.material.opacity = Math.min(1, elapsed * 5) * Math.max(0, 1 - burst * 4);
      if (burst > 0 && !impact.changed) {
        impact.changed = true;
        place(impact.next);
      }
      impact.face.opacity = Math.min(1, (1 - burst) * 1.7);
      const travel = 1 - Math.exp(-burst * 3.4);
      impact.pieces.forEach(({ mesh, x, y, angle }) => {
        mesh.visible = burst > 0;
        mesh.position.set(x * travel, y * travel - burst * burst * 2.8, burst * 1.2);
        mesh.rotation.set(angle * burst, angle * burst * 2, angle * burst);
      });
      if (burst >= 1) removeImpact();
    }
    if (auto && ready && photos.length > 1 && clock >= nextAuto) {
      nextAuto = clock + 7;
      strike();
    }
    renderer.render(scene, camera);
    raf = requestAnimationFrame(render);
  }

  function resume() {
    if (!alive || raf || !inView || document.hidden) return;
    last = performance.now();
    raf = requestAnimationFrame(render);
  }

  const visibility = new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; resume(); });
  const resize = new ResizeObserver(([entry]) => {
    const { width, height } = entry.contentRect;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    aspect = width / height;
    camera.aspect = aspect;
    camera.fov = aspect < .8 ? 51 : 43;
    const fit = 3.9 / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * aspect);
    camera.position.set(0, .18, Math.max(6.6, fit));
    camera.lookAt(0, 0, -1);
    camera.updateProjectionMatrix();
  });
  resize.observe(canvas);
  visibility.observe(canvas);
  document.addEventListener("visibilitychange", resume);
  const loseContext = (event) => { event.preventDefault(); onFailure(); };
  canvas.addEventListener("webglcontextlost", loseContext);
  place(0, true);
  resume();

  return {
    setTheme,
    setAutoPlay(value) { auto = value; nextAuto = clock + 3.5; },
    drag(offset) { drag = offset; },
    move(direction) { removeImpact(); place(active + direction); },
    click(clientX, clientY) {
      const box = canvas.getBoundingClientRect();
      pointer.set((clientX - box.left) / box.width * 2 - 1, 1 - (clientY - box.top) / box.height * 2);
      ray.setFromCamera(pointer, camera);
      const visible = frames.filter((frame) => frame.group.visible);
      const hit = ray.intersectObjects(visible.map((frame) => frame.photo), false)[0];
      if (hit) strike(visible.find((frame) => frame.photo === hit.object), hit.uv);
    },
    strike,
    dispose() {
      alive = false;
      cancelAnimationFrame(raf);
      visibility.disconnect();
      resize.disconnect();
      document.removeEventListener("visibilitychange", resume);
      canvas.removeEventListener("webglcontextlost", loseContext);
      removeImpact();
      objects.forEach((object) => object.dispose());
      for (const texture of textures.values()) texture.then(disposeTexture);
      environment.dispose();
      renderer.dispose();
    },
  };
}
