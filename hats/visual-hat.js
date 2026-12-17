import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {DecalGeometry} from 'three/addons/geometries/DecalGeometry.js';
import {createHatZones, hatProjection} from '../v20/hat-renderer.js';
import {HAT_CROWN_CENTER_Y} from './embroidery-estimate.js';

const modelUrl = 'https://gsxuhpffgdffsqksrkrf.supabase.co/storage/v1/object/public/garments/hat.glb';

export async function loadHatView(stage, controls) {
  const renderer = new THREE.WebGLRenderer({alpha: true, antialias: true, powerPreference: 'low-power'});
  try {
    const response = await fetch(modelUrl, {signal: AbortSignal.timeout(18000)});
    if (!response.ok) throw new Error('The hat model could not be loaded.');
    const model = await new GLTFLoader().parseAsync(await response.arrayBuffer(), new URL('.', modelUrl).href);
    return mountModel(stage, renderer, model.scene, controls);
  } catch (error) {
    renderer.dispose();
    throw error;
  }
}

function liftDecal(geometry, height) {
  const raised = geometry.clone();
  const positions = raised.getAttribute('position');
  const normals = raised.getAttribute('normal');
  for (let i = 0; i < positions.count; i++) {
    positions.setXYZ(i, positions.getX(i) + normals.getX(i) * height,
      positions.getY(i) + normals.getY(i) * height, positions.getZ(i) + normals.getZ(i) * height);
  }
  raised.computeBoundingSphere();
  return raised;
}

function fabricTexture(renderer, paint) {
  const tile = document.createElement('canvas');
  tile.width = tile.height = 64;
  const ctx = tile.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, 64, 64);
  paint(ctx);
  const texture = new THREE.CanvasTexture(tile);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return texture;
}

function addFabricUV(geometry, project) {
  const positions = geometry.getAttribute('position');
  const uv = new Float32Array(positions.count * 2);
  for (let i = 0; i < positions.count; i++) {
    project(uv, i * 2, positions.getX(i), positions.getY(i), positions.getZ(i));
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

function makeTruckerMaterials(front, bounds, renderer) {
  const group = front.parent;
  const rest = group.getObjectByName('Hat_Rest');
  const fullRest = rest.geometry;
  const center = bounds.getCenter(new THREE.Vector3());
  const size = bounds.getSize(new THREE.Vector3());
  const positions = fullRest.getAttribute('position');
  const frontIndices = [], backIndices = [];
  for (let i = 0; i < positions.count; i += 3) {
    const z = (positions.getZ(i) + positions.getZ(i + 1) + positions.getZ(i + 2)) / 3;
    // The bill projects forward from this boundary. Only the rear crown
    // receives the mesh color, leaving the bill and front fabric together.
    (z < center.z ? backIndices : frontIndices).push(i, i + 1, i + 2);
  }
  function section(indices) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', positions);
    geometry.setAttribute('normal', fullRest.getAttribute('normal'));
    geometry.setIndex(new THREE.BufferAttribute(Uint32Array.from(indices), 1));
    geometry.boundingSphere = fullRest.boundingSphere;
    return geometry;
  }
  const solid = section(frontIndices);
  const back = section(backIndices);
  const crownBase = bounds.min.y + size.y * .28;
  addFabricUV(back, (uv, at, x, y, z) => {
    const radial = Math.hypot((x - center.x) / size.x, (z - center.z) / size.z);
    uv[at] = Math.atan2(x - center.x, center.z - z) * 5.8;
    uv[at + 1] = Math.atan2((y - crownBase) / size.y, radial) * 6.4;
  });
  const meshMaterial = rest.material.clone();
  meshMaterial.map = fabricTexture(renderer, ctx => {
    for (let row = 0; row < 4; row++) {
      for (let column = 0; column < 4; column++) {
        const x = column * 16 + 4 + row % 2 * 8, y = row * 16 + 8;
        ctx.beginPath();
        ctx.ellipse(x, y, 3, 3.6, 0, 0, 2 * Math.PI);
        ctx.fillStyle = '#b8b8b8';
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(x, y + .4, 2.2, 2.7, 0, 0, 2 * Math.PI);
        ctx.fillStyle = '#888';
        ctx.fill();
      }
    }
  });
  const meshBack = new THREE.Mesh(back, meshMaterial);
  group.add(meshBack);
  meshBack.visible = false;

  const cloth = fabricTexture(renderer, ctx => {
    for (let y = 0; y < 64; y++) {
      for (let x = 0; x < 64; x++) {
        const shade = 175 + ((x * 37 ^ y * 67 ^ x * y * 13) & 63);
        ctx.fillStyle = 'rgb(' + shade + ' ' + shade + ' ' + shade + ')';
        ctx.fillRect(x, y, 1, 1);
      }
    }
  });
  const fabricMeshes = group.children.filter(mesh => mesh !== meshBack && mesh !== rest);
  const fabricMaterials = new Set(fabricMeshes.map(mesh => mesh.material).concat(rest.material));
  for (const geometry of fabricMeshes.map(mesh => mesh.geometry).concat(solid)) {
    addFabricUV(geometry, (uv, at, x, y, z) => {
      uv[at] = x / size.x * 8;
      uv[at + 1] = (y + z * .4) / size.y * 8;
    });
  }
  return colorway => {
    rest.geometry = colorway ? solid : fullRest;
    meshBack.visible = Boolean(colorway);
    if (colorway) meshMaterial.color.set(colorway.back);
    const map = colorway?.heather ? cloth : null;
    for (const material of fabricMaterials) {
      if (material.map === map) continue;
      material.map = map;
      material.needsUpdate = true;
    }
  };
}

function mountModel(stage, renderer, hat, {setAngle, getAngle, draw}) {
  const scene = new THREE.Scene();
  scene.add(hat);
  let source;
  hat.traverse(node => {
    if (node.isMesh && node.geometry?.getAttribute('position')?.count === 295786) source = node;
  });
  if (!source) throw new Error('The calibrated hat mesh could not be found.');
  const zones = createHatZones(source);
  if (!zones) throw new Error('The hat geometry did not match the artwork projection.');
  const bounds = new THREE.Box3().setFromObject(hat);
  const dimensions = bounds.getSize(new THREE.Vector3());
  hat.position.sub(bounds.getCenter(new THREE.Vector3()));
  scene.updateMatrixWorld(true);

  const front = zones.get('Front Panel');
  const hatMaterials = new Set(front.parent.children.map(mesh => mesh.material));
  const projection = hatProjection(front, 'Front Panel');
  const decalCanvas = document.createElement('canvas');
  decalCanvas.width = 1024;
  decalCanvas.height = Math.max(1, Math.round(1024 * projection.d.y / projection.d.x));
  const ctx = decalCanvas.getContext('2d');
  const texture = new THREE.CanvasTexture(decalCanvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const frontDecal = new DecalGeometry(front, projection.p, projection.r, projection.d);
  const decal = new THREE.Mesh(
    frontDecal,
    new THREE.MeshStandardMaterial({
      map: texture, alphaTest: .02, transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -4, roughness: .72
    })
  );
  decal.renderOrder = 10;
  scene.add(decal);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xa6a8af, 2.1));
  const key = new THREE.DirectionalLight(0xfff4e9, 2.4);
  key.position.set(-3, 5, 4);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xdfe8ff, .8);
  fill.position.set(2, 1, -3);
  scene.add(fill);
  const maxDimension = Math.max(...dimensions);
  const camera = new THREE.PerspectiveCamera(34, 1, .02, 40);
  const hatCenter = new THREE.Vector3(0, -.03 * maxDimension, .12 * maxDimension);
  const artworkCenter = projection.p.clone();
  artworkCenter.y += (.5 - HAT_CROWN_CENTER_Y) * projection.d.y;
  artworkCenter.z += .18 * projection.d.z;
  const surface = renderer.domElement;
  surface.className = 'model';
  surface.setAttribute('role', 'img');
  surface.setAttribute('aria-label', 'Rotatable 3D hat preview');
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  stage.append(surface);
  const resize = () => {
    const {clientWidth: width, clientHeight: height} = stage;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    draw();
  };
  new ResizeObserver(resize).observe(stage);
  resize();

  let drag;
  surface.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    drag = {id: event.pointerId, x: event.clientX, angle: getAngle()};
    surface.setPointerCapture(event.pointerId);
  });
  surface.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    setAngle(Math.max(-65, Math.min(65, drag.angle + (event.clientX - drag.x) * .42)));
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    surface.addEventListener(type, event => {if (drag?.id === event.pointerId) drag = null;});
  }

  let previousColor, previousColorway, setTruckerColor, paintLogo, raisedPatch;
  return {
    canvas: surface,
    draw(state, nextLogo) {
      const colorway = state.style === 'richardson' ? state.richardsonColor : undefined;
      const color = colorway?.front ?? state.color;
      if (previousColor !== color || previousColorway !== colorway) {
        for (const material of hatMaterials) material.color.set(color);
        if (colorway) setTruckerColor ??= makeTruckerMaterials(front, source.geometry.boundingBox, renderer);
        setTruckerColor?.(colorway);
        previousColor = color;
        previousColorway = colorway;
      }
      // Color and angle changes leave the existing stitch texture on the GPU.
      const patchStyle = state.mode === 'patch' ? [state.patchBackground, state.patchPrint, state.patchShape].join('/') : '';
      const changed = paintLogo?.mode !== state.mode || paintLogo?.scale !== state.scale || paintLogo?.guide !== state.showGuide ||
        paintLogo?.revision !== state.artRevision || paintLogo?.patchStyle !== patchStyle;
      if (changed) {
        if (state.mode === 'patch') {
          raisedPatch ??= liftDecal(frontDecal, maxDimension * .006);
          decal.geometry = raisedPatch;
        } else {
          decal.geometry = frontDecal;
        }
        ctx.clearRect(0, 0, decalCanvas.width, decalCanvas.height);
        nextLogo(ctx, decalCanvas.width, decalCanvas.height, state.showGuide);
        texture.needsUpdate = true;
        paintLogo = {mode: state.mode, scale: state.scale, revision: state.artRevision, patchStyle, guide: state.showGuide};
      }
      const angle = THREE.MathUtils.degToRad(state.angle);
      const radius = maxDimension * Math.max(1.47, 1.85 / camera.aspect);
      camera.position.set(Math.sin(angle) * radius, maxDimension * .36, Math.cos(angle) * radius);
      const zoom = state.detail ? 2.2 : 1;
      if (camera.zoom !== zoom) {
        camera.zoom = zoom;
        camera.updateProjectionMatrix();
      }
      camera.lookAt(state.detail ? artworkCenter : hatCenter);
      renderer.render(scene, camera);
    }
  };
}
