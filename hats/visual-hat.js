import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {finishHat} from '../v20/hat-finish.js';
import {truckerFinish} from './trucker-finish.js';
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

// Keep the physical placement frame the existing embroidery estimator and
// quote previews use. The new shell extends farther than the old decal.
// The print and patch are attached to the exact front surface, never the
// mesh panels, underside or button.
const frame = {width:1.07423115, height:.66234909, centerY:.11941108};
function logoSurface(front) {
  const geometry = front.geometry.clone();
  const {position,uv} = geometry.attributes;
  for (let i=0;i<position.count;i++) {
    uv.setXY(i,.5+position.getX(i)/frame.width,.5+(position.getY(i)-frame.centerY)/frame.height);
  }
  return geometry;
}

function mountModel(stage, renderer, hat, {setAngle, getAngle, draw}) {
  const scene = new THREE.Scene();
  scene.add(hat);
  let source;
  hat.traverse(node => {
    if (node.isMesh && node.geometry?.getAttribute('position')?.count === 295786) source = node;
  });
  if (!source) throw new Error('The calibrated hat mesh could not be found.');
  const zones = finishHat(source, THREE);
  if (!zones) throw new Error('The hat geometry did not match the artwork projection.');
  const bounds = new THREE.Box3().setFromObject(hat);
  const dimensions = bounds.getSize(new THREE.Vector3());
  hat.position.sub(bounds.getCenter(new THREE.Vector3()));
  scene.updateMatrixWorld(true);

  const front = zones.get('Front Panel');
  const setFabrics = truckerFinish(zones);
  const decalCanvas = document.createElement('canvas');
  decalCanvas.width = 1024;
  decalCanvas.height = Math.max(1, Math.round(1024 * frame.height / frame.width));
  const ctx = decalCanvas.getContext('2d');
  const texture = new THREE.CanvasTexture(decalCanvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const frontDecal = logoSurface(front);
  const decal = new THREE.Mesh(
    frontDecal,
    new THREE.MeshStandardMaterial({
      map: texture, alphaTest: .02, transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -4, roughness: .72
    })
  );
  decal.renderOrder = 10;
  front.add(decal);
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
  const artworkCenter = front.localToWorld(
    new THREE.Vector3(0,frame.centerY+(.5-HAT_CROWN_CENTER_Y)*frame.height,.32)
  );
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
    const angle = drag.angle + (event.clientX - drag.x) * .42;
    setAngle(((angle+180)%360+360)%360-180);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    surface.addEventListener(type, event => {if (drag?.id === event.pointerId) drag = null;});
  }

  let previousColor, previousColorway, paintLogo, raisedPatch;
  return {
    canvas: surface,
    draw(state, nextLogo) {
      const colorway = state.style === 'richardson' ? state.richardsonColor : undefined;
      const color = colorway?.front ?? state.color;
      if (previousColor !== color || previousColorway !== colorway) {
        setFabrics(color, colorway);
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
      // Keep the entire crown in frame when the bill swings out to the side.
      hatCenter.z = .12*maxDimension*Math.max(0,Math.cos(angle)) + .22*Math.min(0,Math.cos(angle));
      camera.lookAt(state.detail && Math.abs(state.angle)<=65 ? artworkCenter : hatCenter);
      renderer.render(scene, camera);
    }
  };
}
