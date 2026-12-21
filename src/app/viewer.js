import * as THREE from 'three';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { applyBrushInPlace } from '../lib/sculpt.js';
import { RigView } from './rig-view.js';
import { PRIMITIVES } from '../lib/primitives.js';
import { buildParticleCommand, normalizeParticleEffect } from '../lib/vfx.js';
import { validateEnvironment } from '../lib/environment.js';

const ACCENT = 0xff7aa8;

export const PRIMITIVE_LABELS = Object.fromEntries(
  Object.entries(PRIMITIVES).map(([key, value]) => [key, value.label]),
);

export class Viewer {
  constructor(host, callbacks = {}) {
    this.host = host;
    this.callbacks = callbacks;
    this.mode = 'object';
    this.objects = [];
    this.groups = [];
    this.selectedGroup = null;
    this.selected = null;
    this.objectCounter = 0;
    this.pointers = new Map();
    this.gesture = null;
    this.moveInput = { x: 0, y: 0 };
    this.stroke = null;
    this.history = [];
    this.redoHistory = [];
    this.historyLimit = 24;
    this.brush = { brush: 'clay', radius: 0.34, strength: 0.5, symmetry: true };
    this.tempVector = new THREE.Vector3();
    this.tempVector2 = new THREE.Vector3();
    this.tempMatrix = new THREE.Matrix3();

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0c0d12);
    this.scene.fog = new THREE.Fog(0x0c0d12, 15, 44);

    this.camera = new THREE.PerspectiveCamera(42, 1, 0.05, 200);
    this.orbit = {
      yaw: 0.62,
      pitch: 0.28,
      distance: 6.8,
      target: new THREE.Vector3(0, 1.3, 0),
    };
    this.updateCamera();

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.className = 'viewport-canvas';
    this.renderer.domElement.setAttribute('aria-label', '3D viewport');
    this.renderer.domElement.style.touchAction = 'none';
    host.appendChild(this.renderer.domElement);

    this.modelRoot = new THREE.Group();
    this.modelRoot.name = 'ModelRoot';
    this.scene.add(this.modelRoot);

    this.rigView = new RigView(this.scene);
    this.rigView.setVisible(false);

    this.setupScene();
    this.setEnvironment();
    this.setupSelection();
    this.setupRing();
    this.setupTransformControls();
    this.bindInput();
    this.resize();
    this.orbit.distance = this.camera.aspect < 0.8 ? 9.3 : 7.2;
    this.updateCamera();

    this.clock = new THREE.Clock();
    this.frameHandle = requestAnimationFrame(() => this.animate());
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(host);
  }

  setupScene() {
    const hemi = new THREE.HemisphereLight(0xb8caff, 0x241820, 1.55);
    this.scene.add(hemi);
    this.environmentHemi = hemi;

    const key = new THREE.DirectionalLight(0xffe1d6, 2.7);
    key.position.set(4.5, 8, 5.5);
    this.scene.add(key);
    this.environmentKey = key;
    key.castShadow = true;
    key.shadow.camera.left = -20; key.shadow.camera.right = 20;
    key.shadow.camera.top = 20; key.shadow.camera.bottom = -20;
    key.shadow.camera.near = .5; key.shadow.camera.far = 80;
    key.shadow.bias = -0.0003; key.shadow.normalBias = .025;
    this.scene.add(key.target);

    const fill = new THREE.DirectionalLight(0x7d9dff, 1.35);
    fill.position.set(-5.5, 3.5, -3.5);
    this.scene.add(fill);
    this.environmentFill = fill;

    const rim = new THREE.DirectionalLight(0xff7aa8, 1.1);
    rim.position.set(-1, 4.5, -7);
    this.scene.add(rim);
    this.environmentRim = rim;

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(90, 90),
      new THREE.MeshStandardMaterial({ color: 0x626572, roughness: 0.96, metalness: 0.02 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.002;
    ground.receiveShadow = true;
    this.scene.add(ground);

    const grid = new THREE.GridHelper(56, 56, 0x3a4054, 0x1c1f2a);
    grid.position.y = 0.002;
    grid.material.transparent = true;
    grid.material.opacity = 0.58;
    this.scene.add(grid);

  }

  setEnvironment(settings) {
    const env = validateEnvironment(settings);
    this.environment = env;
    const sunAngle = (env.time - 6) / 24 * Math.PI * 2;
    const day = Math.max(0, Math.sin(sunAngle));
    const twilight = Math.max(0, 1 - Math.abs(Math.sin(sunAngle)) * 4);
    const sky = new THREE.Color(env.skyColor).multiplyScalar(0.14 + 0.86 * day);
    if (twilight > 0) sky.lerp(new THREE.Color('#b56870'), twilight * .38);
    this.scene.background = sky;
    this.scene.fog = env.fogEnabled ? new THREE.Fog(env.fogColor, env.fogNear, env.fogFar) : null;
    this.environmentKey.color.set(env.lightColor);
    this.environmentKey.intensity = env.brightness * (0.15 + 2.2 * day);
    this.sunDirection = new THREE.Vector3(Math.cos(sunAngle) * 22, Math.max(.12, Math.sin(sunAngle)) * 22, 11);
    this.updateSunPosition();
    this.renderer.toneMappingExposure = env.exposure;
    this.renderer.shadowMap.enabled = env.shadowsEnabled;
    this.environmentKey.castShadow = env.shadowsEnabled;
    this.environmentKey.shadow.intensity = env.shadowStrength;
    const mapSize = this.environmentKey.shadow.mapSize;
    if (mapSize.x !== env.shadowQuality) {
      mapSize.set(env.shadowQuality, env.shadowQuality);
      if (this.environmentKey.shadow.map) { this.environmentKey.shadow.map.dispose(); this.environmentKey.shadow.map = null; }
    }
    this.environmentHemi.intensity = env.brightness * env.ambient * (0.45 + 1.1 * day);
    this.environmentFill.intensity = env.brightness * (.35 + .65 * day);
    this.environmentRim.intensity = env.brightness * .3;
  }

  updateSunPosition() {
    if (!this.environmentKey || !this.sunDirection) return;
    this.environmentKey.target.position.copy(this.orbit.target);
    this.environmentKey.target.updateMatrixWorld();
    this.environmentKey.position.copy(this.orbit.target).add(this.sunDirection);
  }

  setupSelection() {
    this.selectionBox = new THREE.BoxHelper(new THREE.Object3D(), ACCENT);
    this.selectionBox.material.depthTest = false;
    this.selectionBox.material.transparent = true;
    this.selectionBox.material.opacity = 0.92;
    this.selectionBox.renderOrder = 10;
    this.selectionBox.visible = false;
    this.scene.add(this.selectionBox);
  }

  setupRing() {
    this.ring = new THREE.Mesh(
      new THREE.RingGeometry(0.92, 1, 56),
      new THREE.MeshBasicMaterial({
        color: ACCENT,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
        depthTest: false,
      }),
    );
    this.ring.renderOrder = 12;
    this.ring.visible = false;
    this.scene.add(this.ring);
  }

  setupTransformControls() {
    // Feed pointer events ourselves so gizmos do not steal sculpt or multi-touch gestures.
    this.transformControls = new TransformControls(this.camera);
    this.transformControls.setSize(0.9);
    this.transformMode = 'select';
    this.transformPointer = null;
    this.scene.add(this.transformControls.getHelper());
    this.transformControls.addEventListener('mouseDown', () => {
      this.transformBefore = this.captureTransform(this.selectedGroup || this.selected);
    });
    this.transformControls.addEventListener('objectChange', () => {
      this.updateSelectionBox();
      this.callbacks.onSelectionChange?.(this.getSelectionInfo());
    });
    this.transformControls.addEventListener('mouseUp', () => {
      const before = this.transformBefore;
      this.transformBefore = null;
      const target = this.selectedGroup || this.selected;
      if (!before || !target) return;
      const after = this.captureTransform(target);
      if (JSON.stringify(before) !== JSON.stringify(after)) {
        this.history.push({ kind: 'transform', mesh: target, before, after });
        if (this.history.length > this.historyLimit) this.history.shift();
        this.redoHistory = [];
        this.callbacks.onHistoryChange?.(this.canUndo(), this.canRedo());
        this.callbacks.onSceneChange?.(this.getStats());
      }
    });
  }

  captureTransform(mesh) {
    return mesh ? { position: mesh.position.toArray(), quaternion: mesh.quaternion.toArray(), scale: mesh.scale.toArray() } : null;
  }

  applyTransform(mesh, transform) {
    mesh.position.fromArray(transform.position);
    mesh.quaternion.fromArray(transform.quaternion);
    mesh.scale.fromArray(transform.scale);
    mesh.updateMatrixWorld(true);
    if (this.selected === mesh) this.callbacks.onSelectionChange?.(this.getSelectionInfo());
  }

  setTransformMode(mode) {
    if (!['select', 'translate', 'rotate', 'scale'].includes(mode)) throw new Error('Invalid transform mode');
    if (mode === 'scale' && this.selectedGroup) throw new Error('Ungroup before scaling individual parts');
    this.transformMode = mode;
    this.syncTransformControls();
  }

  syncTransformControls() {
    if (!this.transformControls) return;
    const target = this.selectedGroup || this.selected;
    if (this.mode === 'object' && target && this.transformMode !== 'select') {
      this.transformControls.setMode(this.transformMode);
      this.transformControls.attach(target);
    } else this.transformControls.detach();
  }

  transformPointerPosition(event, button) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    return { x: (event.clientX - rect.left) / rect.width * 2 - 1, y: -(event.clientY - rect.top) / rect.height * 2 + 1, button };
  }

  bindInput() {
    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointerdown', (event) => this.onPointerDown(event));
    canvas.addEventListener('pointermove', (event) => this.onPointerMove(event));
    canvas.addEventListener('pointerup', (event) => this.onPointerUp(event));
    canvas.addEventListener('pointercancel', (event) => this.onPointerUp(event));
    canvas.addEventListener('pointerleave', () => {
      if (this.pointers.size === 0) this.ring.visible = false;
    });
    canvas.addEventListener('wheel', (event) => {
      event.preventDefault();
      this.orbit.distance = THREE.MathUtils.clamp(
        this.orbit.distance * Math.exp(event.deltaY * 0.0011),
        1.3,
        36,
      );
      this.updateCamera();
    }, { passive: false });
    canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  }

  resize() {
    const width = Math.max(1, this.host.clientWidth);
    const height = Math.max(1, this.host.clientHeight);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  animate() {
    this.frameHandle = requestAnimationFrame(() => this.animate());
    const dt = Math.min(0.05, this.clock.getDelta());
    this.updateMovement(dt);
    this.updateParticlePreviews(dt);
    this.callbacks.onFrame?.(dt);
    this.renderer.render(this.scene, this.camera);
  }

  updateCamera() {
    const cp = Math.cos(this.orbit.pitch);
    const sp = Math.sin(this.orbit.pitch);
    this.camera.position.set(
      this.orbit.target.x + this.orbit.distance * cp * Math.sin(this.orbit.yaw),
      this.orbit.target.y + this.orbit.distance * sp,
      this.orbit.target.z + this.orbit.distance * cp * Math.cos(this.orbit.yaw),
    );
    this.camera.lookAt(this.orbit.target);
    this.updateSunPosition();
  }

  frameBox(box, padding = 1.2) {
    if (!box || box.isEmpty()) return;
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    const verticalFov = THREE.MathUtils.degToRad(this.camera.fov);
    const horizontalFov = 2 * Math.atan(Math.tan(verticalFov / 2) * this.camera.aspect);
    const limitingFov = Math.min(verticalFov, horizontalFov);
    const radius = Math.max(0.6, sphere.radius);
    const distance = radius / Math.max(0.08, Math.sin(limitingFov / 2));
    this.orbit.target.copy(sphere.center);
    this.orbit.distance = THREE.MathUtils.clamp(distance * padding, 1.8, 40);
    this.updateCamera();
  }

  frameSelected() {
    if (this.mode === 'animate') {
      this.frameBox(this.rigView.getBounds(), 1.15);
      return;
    }
    if (this.selected) {
      this.selected.updateWorldMatrix(true, false);
      this.frameBox(new THREE.Box3().setFromObject(this.selectedGroup || this.selected), 1.9);
      return;
    }
    if (this.objects.length > 0) {
      const box = new THREE.Box3();
      this.objects.forEach((object) => box.expandByObject(object));
      this.frameBox(box, 1.7);
    }
  }

  setMode(mode) {
    const wasAnimate = this.mode === 'animate';
    this.mode = mode;
    if (mode !== 'object' && this.selectedGroup) this.selectedGroup = null;
    this.syncTransformControls();
    const animate = mode === 'animate';
    this.modelRoot.visible = !animate;
    this.rigView.setVisible(animate);
    this.ring.visible = false;
    this.selectionBox.visible = mode === 'object' && Boolean(this.selected);
    if (animate) {
      this.frameBox(this.rigView.getBounds(), 1.15);
    } else if (wasAnimate && this.selected) {
      this.frameSelected();
    }
    this.callbacks.onSelectionChange?.(this.getSelectionInfo());
  }

  setMoveInput(x, y) {
    this.moveInput.x = THREE.MathUtils.clamp(Number.isFinite(x) ? x : 0, -1, 1);
    this.moveInput.y = THREE.MathUtils.clamp(Number.isFinite(y) ? y : 0, -1, 1);
  }

  updateMovement(dt) {
    const { x, y } = this.moveInput;
    if (!x && !y) return;
    // Fly along the camera viewing direction, including pitch.
    const speed = Math.max(2, Math.min(12, this.orbit.distance * 0.9)) * Math.min(0.05, Math.max(0, dt));
    const right = new THREE.Vector3(Math.cos(this.orbit.yaw), 0, -Math.sin(this.orbit.yaw));
    const cp = Math.cos(this.orbit.pitch);
    const forward = new THREE.Vector3(-cp * Math.sin(this.orbit.yaw), -Math.sin(this.orbit.pitch), -cp * Math.cos(this.orbit.yaw));
    this.orbit.target.addScaledVector(right, x * speed).addScaledVector(forward, -y * speed);
    this.updateCamera();
  }

  lookBy(dx, dy, sensitivity) {
    // Rotate the view in place rather than orbiting around a distant point.
    const position = this.camera.position.clone();
    this.orbit.yaw -= dx * sensitivity;
    this.orbit.pitch = THREE.MathUtils.clamp(this.orbit.pitch + dy * sensitivity, -1.5, 1.5);
    const cp = Math.cos(this.orbit.pitch);
    this.orbit.target.set(
      position.x - this.orbit.distance * cp * Math.sin(this.orbit.yaw),
      position.y - this.orbit.distance * Math.sin(this.orbit.pitch),
      position.z - this.orbit.distance * cp * Math.cos(this.orbit.yaw),
    );
    this.updateCamera();
  }

  setBrush(settings) {
    this.brush = { ...this.brush, ...settings };
  }

  addPrimitive(kind, options = {}) {
    const primitive = PRIMITIVES[kind] ?? PRIMITIVES.box;
    const geometry = primitive.build();
    geometry.computeVertexNormals();
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    const material = new THREE.MeshStandardMaterial({
      color: primitive.color,
      roughness: 0.54,
      metalness: 0.05,
      flatShading: false,
    });
    const mesh = new THREE.Mesh(geometry, material);
    const sameKind = this.objects.filter((object) => object.userData.kind === kind).length;
    const name = sameKind > 0 ? `${primitive.label} ${sameKind + 1}` : primitive.label;
    mesh.name = name;
    mesh.userData = {
      id: `object_${++this.objectCounter}`,
      kind,
      name,
      primitiveColor: primitive.color,
    };
    // The target is the point at the center of the camera view.
    mesh.position.copy(this.orbit.target);
    if (options.position) mesh.position.fromArray(options.position);
    if (primitive.rotationX) mesh.rotation.x = primitive.rotationX;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.modelRoot.add(mesh);
    this.objects.push(mesh);
    this.select(mesh.userData.id);
    this.callbacks.onSceneChange?.(this.getStats());
    return mesh;
  }

  getObject(id) {
    return this.objects.find((object) => object.userData.id === id) ?? null;
  }

  select(id) {
    this.selectedGroup = null;
    this.selected = id ? this.getObject(id) : null;
    this.syncTransformControls();
    this.updateSelectionBox();
    this.callbacks.onSelectionChange?.(this.getSelectionInfo());
  }

  getSelectionInfo() {
    if (!this.selected || this.selectedGroup || this.mode === 'animate') return null;
    const mesh = this.selected;
    const material = mesh.material;
    return {
      id: mesh.userData.id,
      name: mesh.name,
      kind: mesh.userData.kind,
      position: mesh.position.toArray(),
      rotation: [
        THREE.MathUtils.radToDeg(mesh.rotation.x),
        THREE.MathUtils.radToDeg(mesh.rotation.y),
        THREE.MathUtils.radToDeg(mesh.rotation.z),
      ],
      scale: mesh.scale.toArray(),
      color: `#${material.color.getHexString(THREE.SRGBColorSpace)}`,
      roughness: material.roughness,
      metalness: material.metalness,
      vertices: mesh.geometry.attributes.position.count,
      triangles: mesh.geometry.index ? mesh.geometry.index.count / 3 : mesh.geometry.attributes.position.count / 3,
    };
  }

  updateSelectionBox() {
    if (!this.selected || this.mode !== 'object') {
      this.selectionBox.visible = false;
      return;
    }
    this.selected.updateWorldMatrix(true, false);
    this.selectionBox.setFromObject(this.selectedGroup || this.selected);
    this.selectionBox.visible = true;
  }

  setSelectedName(name) {
    if (!this.selected) return;
    const trimmed = String(name || '').trim();
    if (!trimmed) return;
    this.selected.name = trimmed;
    this.selected.userData.name = trimmed;
    this.callbacks.onSelectionChange?.(this.getSelectionInfo());
    this.callbacks.onSceneChange?.(this.getStats());
  }

  setSelectedTransform(property, axis, value) {
    if (!this.selected || !Number.isFinite(value)) return;
    if (property === 'rotation') {
      this.selected.rotation[axis] = THREE.MathUtils.degToRad(value);
    } else {
      this.selected[property][axis] = value;
    }
    this.selected.updateMatrixWorld(true);
    this.updateSelectionBox();
    this.callbacks.onSelectionChange?.(this.getSelectionInfo());
    this.callbacks.onSceneChange?.(this.getStats());
  }

  setSelectedColor(hex) {
    if (!this.selected) return;
    this.selected.material.color.set(hex);
    this.callbacks.onSelectionChange?.(this.getSelectionInfo());
  }

  setSelectedMaterial(key, value) {
    if (!this.selected) return;
    if (key === 'roughness' || key === 'metalness') {
      this.selected.material[key] = THREE.MathUtils.clamp(value, 0, 1);
    }
    this.callbacks.onSelectionChange?.(this.getSelectionInfo());
  }

  clearParticlePreview(mesh) {
    const preview = mesh.userData.particlePreview;
    if (!preview) return;
    mesh.remove(preview);
    preview.geometry.dispose(); preview.material.dispose();
    delete mesh.userData.particlePreview;
  }

  setParticleEffect(mesh, options) {
    if (!mesh || !this.objects.includes(mesh)) throw new Error('Select a part first');
    if (options) buildParticleCommand(options); // Validate before changing the existing effect.
    this.clearParticlePreview(mesh);
    delete mesh.userData.particleEffect;
    if (!options) return;
    const effect = normalizeParticleEffect(options);
    mesh.userData.particleEffect = effect;
    const count = Math.min(160, Math.ceil(effect.rate * effect.lifetime));
    if (!count) return;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    const material = new THREE.PointsMaterial({ color: effect.color, size: Math.max(.03, Math.min(.5, effect.size * .12)), transparent: true, opacity: 1 - effect.transparency, depthWrite: false });
    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    mesh.add(points);
    mesh.userData.particlePreview = points;
  }

  updateParticlePreviews(dt) {
    this.particleTime = (this.particleTime || 0) + dt;
    for (const mesh of this.objects) {
      const effect = mesh.userData.particleEffect, points = mesh.userData.particlePreview;
      if (!effect || !points) continue;
      const positions = points.geometry.attributes.position;
      for (let i = 0; i < positions.count; i++) {
        const age = (this.particleTime + i * effect.lifetime / positions.count) % effect.lifetime;
        const angle = i * 2.39996;
        const fraction = ((i * 73) % 157) / 156;
        const deviation = THREE.MathUtils.degToRad(effect.spread) * Math.sqrt(fraction);
        const radial = Math.sin(deviation) * effect.speed * age;
        const height = Math.cos(deviation) * effect.speed * age + .5 * effect.accelerationY * age * age;
        positions.setXYZ(i, Math.cos(angle) * radial, height, Math.sin(angle) * radial);
      }
      positions.needsUpdate = true;
    }
  }

  deleteSelected() {
    if (!this.selected) return;
    const mesh = this.selected;
    const index = this.objects.indexOf(mesh);
    if (index >= 0) this.objects.splice(index, 1);
    const parent = mesh.parent;
    mesh.removeFromParent();
    if (parent?.userData?.isHaruGroup && parent.children.length === 0) {
      parent.removeFromParent();
      this.groups = this.groups.filter((group) => group !== parent);
    }
    this.clearParticlePreview(mesh);
    mesh.geometry.dispose();
    mesh.material.dispose();
    this.history = this.history.filter((command) => command.mesh !== mesh);
    this.redoHistory = this.redoHistory.filter((command) => command.mesh !== mesh);
    this.selected = null;
    this.selectedGroup = null;
    this.syncTransformControls();
    this.updateSelectionBox();
    this.callbacks.onSelectionChange?.(null);
    this.callbacks.onSceneChange?.(this.getStats());
    this.callbacks.onHistoryChange?.(this.canUndo(), this.canRedo());
  }

  duplicateSelected() {
    if (!this.selected) return;
    const source = this.selected;
    const geometry = source.geometry.clone();
    const material = source.material.clone();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = `${source.name} copy`;
    mesh.userData = {
      ...source.userData,
      particlePreview: undefined,
      id: `object_${++this.objectCounter}`,
      name: mesh.name,
    };
    source.updateWorldMatrix(true, false);
    const localToRoot = new THREE.Matrix4().copy(this.modelRoot.matrixWorld).invert().multiply(source.matrixWorld);
    localToRoot.decompose(mesh.position, mesh.quaternion, mesh.scale);
    mesh.position.x += 0.9;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.modelRoot.add(mesh);
    this.objects.push(mesh);
    if (source.userData.particleEffect) this.setParticleEffect(mesh, source.userData.particleEffect);
    this.select(mesh.userData.id);
    this.callbacks.onSceneChange?.(this.getStats());
  }

  getStats() {
    let triangles = 0;
    let vertices = 0;
    this.objects.forEach((object) => {
      const position = object.geometry.attributes.position;
      vertices += position.count;
      triangles += object.geometry.index ? object.geometry.index.count / 3 : position.count / 3;
    });
    const selected = this.selected && this.mode !== 'animate'
      ? {
        name: this.selected.name,
        triangles: this.selected.geometry.index
          ? this.selected.geometry.index.count / 3
          : this.selected.geometry.attributes.position.count / 3,
      }
      : null;
    return { triangles, vertices, objects: this.objects.length, selected };
  }

  createGroup(ids) {
    const members = [...new Set(ids)].map((id) => this.getObject(id));
    if (members.length < 2 || members.some((mesh) => !mesh || mesh.parent !== this.modelRoot)) throw new Error('Choose at least two ungrouped parts');
    if (!this.groups) this.groups = [];
    const group = new THREE.Group();
    group.name = `Group ${this.groups.length + 1}`;
    group.userData = { isHaruGroup: true, groupId: `group_${Date.now()}_${++this.objectCounter}` };
    this.modelRoot.add(group);
    members.forEach((mesh) => group.attach(mesh));
    this.groups.push(group);
    this.selectGroup(group.userData.groupId);
    this.callbacks.onSceneChange?.(this.getStats());
    return group;
  }

  selectGroup(id) {
    const group = (this.groups || []).find((item) => item.userData.groupId === id);
    if (!group) return;
    this.selectedGroup = group;
    this.selected = group.children.find((child) => this.objects.includes(child)) || null;
    if (this.transformMode === 'scale') this.transformMode = 'select';
    this.syncTransformControls(); this.updateSelectionBox();
    this.callbacks.onSelectionChange?.(this.getSelectionInfo());
  }

  scaleSelectedGroup(factor) {
    const group = this.selectedGroup;
    if (!group) throw new Error('Select a group first');
    const next = group.scale.x * factor;
    if (!Number.isFinite(next) || next < 0.01 || next > 100) throw new Error('Group scale must be between 0.01 and 100');
    const before = this.captureTransform(group);
    group.scale.setScalar(next);
    group.updateMatrixWorld(true);
    this.history.push({ kind: 'transform', mesh: group, before, after: this.captureTransform(group) });
    if (this.history.length > this.historyLimit) this.history.shift();
    this.redoHistory = [];
    this.updateSelectionBox();
    this.callbacks.onHistoryChange?.(this.canUndo(), this.canRedo());
    this.callbacks.onSceneChange?.(this.getStats());
  }

  ungroupSelected() {
    const group = this.selectedGroup;
    if (!group) throw new Error('Select a group first');
    this.modelRoot.updateMatrixWorld(true);
    const members = [...group.children].filter((child) => this.objects.includes(child));
    members.forEach((mesh) => this.modelRoot.attach(mesh));
    group.removeFromParent();
    this.groups = this.groups.filter((item) => item !== group);
    this.history = this.history.filter((command) => command.mesh !== group);
    this.redoHistory = this.redoHistory.filter((command) => command.mesh !== group);
    this.selectedGroup = null;
    this.select(members[0]?.userData.id || null);
    this.callbacks.onHistoryChange?.(this.canUndo(), this.canRedo());
    this.callbacks.onSceneChange?.(this.getStats());
  }

  serializeGroups() {
    return (this.groups || []).map((group) => ({ id: group.userData.groupId, name: group.name,
      position: group.position.toArray(), rotation: [group.rotation.x, group.rotation.y, group.rotation.z], scale: group.scale.toArray() }));
  }

  // Project data preserves local geometry (including sculpt edits), transforms and visibility.
  serializeProject() {
    return this.objects.map((mesh) => ({
      geometry: new THREE.BufferGeometry().copy(mesh.geometry).toJSON(), name: mesh.name, kind: mesh.userData.kind,
      ...(mesh.parent?.userData?.isHaruGroup ? { groupId: mesh.parent.userData.groupId } : {}),
      position: mesh.position.toArray(), rotation: [mesh.rotation.x, mesh.rotation.y, mesh.rotation.z],
      scale: mesh.scale.toArray(), visible: mesh.visible,
      color: mesh.material.color.getHex(), roughness: mesh.material.roughness,
      metalness: mesh.material.metalness,
      ...(mesh.userData.particleEffect ? { particleEffect: { ...mesh.userData.particleEffect } } : {}),
    }));
  }

  restoreProject(objects, groups = []) {
    if (!Array.isArray(groups)) throw new Error('Invalid project groups');
    if (!Array.isArray(objects)) throw new Error('Invalid project objects');
    // Parse everything before replacing the scene so an invalid save cannot destroy the open work.
    const loader = new THREE.BufferGeometryLoader();
    const restored = objects.map((item) => {
      if (item.particleEffect) buildParticleCommand(item.particleEffect);
      const geometry = loader.parse(item.geometry);
      if (!geometry.attributes.position) throw new Error('Missing mesh positions');
      geometry.computeVertexNormals();
      geometry.computeBoundingBox();
      geometry.computeBoundingSphere();
      const material = new THREE.MeshStandardMaterial({ color: item.color, roughness: item.roughness, metalness: item.metalness });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = String(item.name || 'Object');
      mesh.userData = { id: `object_${++this.objectCounter}`, kind: item.kind, name: mesh.name };
      mesh.position.fromArray(item.position);
      mesh.rotation.set(...item.rotation);
      mesh.scale.fromArray(item.scale);
      mesh.visible = item.visible !== false;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      return mesh;
    });
    const restoredGroups = groups.map((item) => {
      if (!item || typeof item.id !== 'string' || typeof item.name !== 'string' || ![item.position, item.rotation, item.scale].every((v) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite)) || (item.scale[0] < 0.01 || item.scale[0] > 100 || item.scale.some((v) => Math.abs(v - item.scale[0]) > 1e-8))) throw new Error('Invalid project group');
      const group = new THREE.Group(); group.name = item.name; group.userData = { isHaruGroup: true, groupId: item.id };
      group.position.fromArray(item.position); group.rotation.set(...item.rotation); group.scale.fromArray(item.scale); return group;
    });
    const groupMap = new Map(restoredGroups.map((group) => [group.userData.groupId, group]));
    if (groupMap.size !== restoredGroups.length || objects.some((item) => item.groupId && !groupMap.has(item.groupId))) throw new Error('Invalid group references');
    this.objects.forEach((mesh) => { mesh.removeFromParent(); this.clearParticlePreview(mesh); mesh.geometry.dispose(); mesh.material.dispose(); });
    (this.groups || []).forEach((group) => group.removeFromParent());
    this.groups = restoredGroups;
    this.groups.forEach((group) => this.modelRoot.add(group));
    this.objects = restored;
    restored.forEach((mesh, index) => {
      (groupMap.get(objects[index].groupId) || this.modelRoot).add(mesh);
      if (objects[index].particleEffect) this.setParticleEffect(mesh, objects[index].particleEffect);
    });
    this.history = [];
    this.redoHistory = [];
    this.selected = null;
    this.selectedGroup = null;
    this.syncTransformControls();
    this.updateSelectionBox();
    this.callbacks.onHistoryChange?.(false, false);
    if (restored.length) this.select(restored[0].userData.id);
    else this.callbacks.onSelectionChange?.(null);
    this.callbacks.onSceneChange?.(this.getStats());
  }

  snapshotModel() {
    return this.objects
      .filter((object) => object.visible)
      .map((object) => {
        object.updateWorldMatrix(true, false);
        const geometry = object.geometry;
        if (!geometry.attributes.normal) geometry.computeVertexNormals();
        const position = geometry.attributes.position;
        const normal = geometry.attributes.normal;
        const indices = geometry.index
          ? Array.from(geometry.index.array)
          : Array.from({ length: position.count }, (_, index) => index);
        const worldPositions = new Array(position.count * 3);
        const worldNormals = new Array(position.count * 3);
        const normalMatrix = this.tempMatrix.getNormalMatrix(object.matrixWorld);
        const vertex = new THREE.Vector3();
        const normalVector = new THREE.Vector3();
        for (let index = 0; index < position.count; index += 1) {
          vertex.fromBufferAttribute(position, index).applyMatrix4(object.matrixWorld);
          worldPositions[index * 3] = vertex.x;
          worldPositions[index * 3 + 1] = vertex.y;
          worldPositions[index * 3 + 2] = vertex.z;
          normalVector.fromBufferAttribute(normal, index).applyNormalMatrix(normalMatrix).normalize();
          worldNormals[index * 3] = normalVector.x;
          worldNormals[index * 3 + 1] = normalVector.y;
          worldNormals[index * 3 + 2] = normalVector.z;
        }
        const material = object.material;
        const colorSrgb = material.color.clone().convertLinearToSRGB();
        return {
          name: object.name,
          positions: worldPositions,
          normals: worldNormals,
          indices,
          color: [material.color.r, material.color.g, material.color.b],
          colorSrgb: [colorSrgb.r, colorSrgb.g, colorSrgb.b],
          metallic: material.metalness,
          roughness: material.roughness,
        };
      });
  }

  setRayFromScreen(clientX, clientY) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const y = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    this.raycaster = this.raycaster ?? new THREE.Raycaster();
    this.raycaster.setFromCamera({ x, y }, this.camera);
    return this.raycaster;
  }

  raycastModel(clientX, clientY) {
    const raycaster = this.setRayFromScreen(clientX, clientY);
    const hits = raycaster.intersectObjects(this.objects, false);
    return hits[0] ?? null;
  }

  updateRing(pointWorld, normalWorld) {
    this.ring.position.copy(pointWorld).addScaledVector(normalWorld, 0.012);
    this.ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normalWorld);
    this.ring.scale.setScalar(this.brush.radius);
    this.ring.visible = true;
  }

  applySculptStamp(stroke, dragLocal = [0, 0, 0]) {
    const geometry = stroke.mesh.geometry;
    const position = geometry.attributes.position;
    const normal = geometry.attributes.normal;
    const indices = geometry.index ? geometry.index.array : null;
    if (!indices) return;
    const affected = applyBrushInPlace({
      positions: position.array,
      normals: normal.array,
      indices,
      center: stroke.center.toArray(),
      radius: stroke.radiusLocal,
      strength: this.brush.strength,
      brush: this.brush.brush,
      drag: dragLocal,
      symmetryX: this.brush.symmetry,
      hitNormal: stroke.normal.toArray(),
    });
    if (affected > 0) {
      stroke.changed = true;
      position.needsUpdate = true;
      geometry.computeVertexNormals();
      geometry.attributes.normal.needsUpdate = true;
      geometry.computeBoundingSphere();
      geometry.computeBoundingBox();
    }
    return affected;
  }

  beginStroke(clientX, clientY) {
    const hit = this.raycastModel(clientX, clientY);
    if (!hit || !hit.object?.userData?.id) return false;
    const mesh = hit.object;
    const geometry = mesh.geometry;
    if (!geometry.index) return false;
    const before = geometry.attributes.position.array.slice();
    const localPoint = mesh.worldToLocal(hit.point.clone());
    const localNormal = hit.face?.normal?.clone() ?? new THREE.Vector3(0, 1, 0);
    localNormal.normalize();
    const scale = mesh.getWorldScale(this.tempVector2);
    const maxScale = Math.max(Math.abs(scale.x), Math.abs(scale.y), Math.abs(scale.z), 0.001);
    this.stroke = {
      mesh,
      before,
      center: localPoint,
      normal: localNormal,
      radiusLocal: this.brush.radius / maxScale,
      startWorld: hit.point.clone(),
      lastLocalPlane: localPoint.clone(),
      changed: false,
    };
    this.ring.visible = true;
    const worldNormal = localNormal.clone().transformDirection(mesh.matrixWorld).normalize();
    this.updateRing(hit.point, worldNormal);
    this.applySculptStamp(this.stroke);
    return true;
  }

  continueStroke(clientX, clientY) {
    if (!this.stroke) return;
    if (this.brush.brush === 'grab') {
      const raycaster = this.setRayFromScreen(clientX, clientY);
      const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(
        this.camera.getWorldDirection(new THREE.Vector3()).negate(),
        this.stroke.startWorld,
      );
      const point = new THREE.Vector3();
      if (!raycaster.ray.intersectPlane(plane, point)) return;
      const local = this.stroke.mesh.worldToLocal(point.clone());
      const drag = local.clone().sub(this.stroke.lastLocalPlane);
      this.stroke.lastLocalPlane.copy(local);
      if (drag.lengthSq() > 1e-12) this.applySculptStamp(this.stroke, drag.toArray());
      return;
    }
    const hit = this.raycastModel(clientX, clientY);
    if (!hit || hit.object !== this.stroke.mesh) return;
    const localPoint = this.stroke.mesh.worldToLocal(hit.point.clone());
    const localNormal = hit.face?.normal?.clone() ?? this.stroke.normal.clone();
    localNormal.normalize();
    this.stroke.center.copy(localPoint);
    this.stroke.normal.copy(localNormal);
    const worldNormal = localNormal.clone().transformDirection(this.stroke.mesh.matrixWorld).normalize();
    this.updateRing(hit.point, worldNormal);
    this.applySculptStamp(this.stroke);
  }

  endStroke() {
    if (!this.stroke) return;
    const stroke = this.stroke;
    this.stroke = null;
    this.ring.visible = false;
    if (!stroke.changed) return;
    const after = stroke.mesh.geometry.attributes.position.array.slice();
    this.history.push({ mesh: stroke.mesh, before: stroke.before, after });
    if (this.history.length > this.historyLimit) this.history.shift();
    this.redoHistory = [];
    this.updateSelectionBox();
    this.callbacks.onSceneChange?.(this.getStats());
    this.callbacks.onHistoryChange?.(this.canUndo(), this.canRedo());
  }

  canUndo() {
    return this.history.length > 0;
  }

  canRedo() {
    return this.redoHistory.length > 0;
  }

  restorePositions(mesh, positions) {
    const attribute = mesh.geometry.attributes.position;
    attribute.array.set(positions);
    attribute.needsUpdate = true;
    mesh.geometry.computeVertexNormals();
    mesh.geometry.computeBoundingSphere();
    mesh.geometry.computeBoundingBox();
  }

  undo() {
    const command = this.history.pop();
    if (!command) return;
    if (command.kind === 'transform') this.applyTransform(command.mesh, command.before);
    else this.restorePositions(command.mesh, command.before);
    this.redoHistory.push(command);
    this.updateSelectionBox();
    this.callbacks.onSceneChange?.(this.getStats());
    this.callbacks.onHistoryChange?.(this.canUndo(), this.canRedo());
  }

  redo() {
    const command = this.redoHistory.pop();
    if (!command) return;
    if (command.kind === 'transform') this.applyTransform(command.mesh, command.after);
    else this.restorePositions(command.mesh, command.after);
    this.history.push(command);
    this.updateSelectionBox();
    this.callbacks.onSceneChange?.(this.getStats());
    this.callbacks.onHistoryChange?.(this.canUndo(), this.canRedo());
  }

  setRig(rigId) {
    this.rigView.build(rigId);
    this.rigView.setVisible(this.mode === 'animate');
    if (this.mode === 'animate') this.frameBox(this.rigView.getBounds(), 1.15);
  }

  setPose(pose) {
    this.rigView.setPose(pose);
  }

  setBoneSelected(name) {
    this.rigView.setSelected(name);
  }

  pickBone(clientX, clientY) {
    const raycaster = this.setRayFromScreen(clientX, clientY);
    return this.rigView.pick(raycaster);
  }

  onPointerDown(event) {
    if (this.transformPointer !== null && this.transformPointer !== undefined) return;
    if (this.transformControls?.object && this.pointers.size === 0 && event.button === 0) {
      this.scene.updateMatrixWorld(true);
      this.camera.updateMatrixWorld();
      const point = this.transformPointerPosition(event, 0);
      this.transformControls.pointerHover(point);
      this.transformControls.pointerDown(point);
      if (this.transformControls.dragging) {
        this.transformPointer = event.pointerId;
        this.renderer.domElement.setPointerCapture?.(event.pointerId);
        return;
      }
    }
    if (event.pointerType === 'mouse' && event.button === 1) event.preventDefault();
    this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    this.renderer.domElement.setPointerCapture?.(event.pointerId);

    if (this.pointers.size === 1) {
      if (this.mode === 'sculpt' && event.button === 0 && !event.altKey) {
        if (this.beginStroke(event.clientX, event.clientY)) {
          this.gesture = { type: 'stroke' };
          return;
        }
      }
      if (event.button === 1) {
        this.gesture = { type: 'pan', x: event.clientX, y: event.clientY };
        return;
      }
      this.gesture = {
        type: 'orbit',
        x: event.clientX,
        y: event.clientY,
        moved: false, startX: event.clientX, startY: event.clientY,
        button: event.button,
      };
      return;
    }

    if (this.pointers.size === 2) {
      if (this.gesture?.type === 'stroke') this.endStroke();
      const points = [...this.pointers.values()];
      const center = new THREE.Vector2(
        (points[0].x + points[1].x) / 2,
        (points[0].y + points[1].y) / 2,
      );
      const distance = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
      this.gesture = { type: 'multi', center, distance };
    } else if (this.pointers.size >= 3) {
      const points = [...this.pointers.values()].slice(0, 3);
      this.gesture = { type: 'three-pan', center: new THREE.Vector2(
        points.reduce((sum, point) => sum + point.x, 0) / 3,
        points.reduce((sum, point) => sum + point.y, 0) / 3,
      ) };
    }
  }

  onPointerMove(event) {
    if (this.transformPointer !== null && this.transformPointer !== undefined) {
      if (event.pointerId === this.transformPointer) this.transformControls.pointerMove(this.transformPointerPosition(event, -1));
      return;
    }
    const previous = this.pointers.get(event.pointerId);
    if (!previous) {
      if (this.mode === 'sculpt' && this.pointers.size === 0) {
        const hit = this.raycastModel(event.clientX, event.clientY);
        if (hit && hit.face) {
          const normal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld).normalize();
          this.updateRing(hit.point, normal);
        } else {
          this.ring.visible = false;
        }
      }
      return;
    }
    this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (this.gesture?.type === 'stroke') {
      this.continueStroke(event.clientX, event.clientY);
      return;
    }

    if (this.gesture?.type === 'pan') {
      const dx = event.clientX - this.gesture.x;
      const dy = event.clientY - this.gesture.y;
      this.gesture.x = event.clientX;
      this.gesture.y = event.clientY;
      const scale = this.orbit.distance * 0.0017;
      const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrix, 0);
      const up = new THREE.Vector3().setFromMatrixColumn(this.camera.matrix, 1);
      this.orbit.target.addScaledVector(right, -dx * scale).addScaledVector(up, dy * scale);
      this.updateCamera();
      return;
    }

    if (this.gesture?.type === 'three-pan') {
      const points = [...this.pointers.values()].slice(0, 3);
      if (points.length < 3) return;
      const center = new THREE.Vector2(points.reduce((sum, point) => sum + point.x, 0) / 3, points.reduce((sum, point) => sum + point.y, 0) / 3);
      const dx = center.x - this.gesture.center.x, dy = center.y - this.gesture.center.y;
      this.gesture.center.copy(center);
      this.camera.updateMatrixWorld();
      const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrix, 0);
      const up = new THREE.Vector3().setFromMatrixColumn(this.camera.matrix, 1);
      const scale = this.orbit.distance * 0.0017;
      this.orbit.target.addScaledVector(right, -dx * scale).addScaledVector(up, dy * scale);
      this.updateCamera();
      return;
    }

    if (this.gesture?.type === 'multi') {
      const points = [...this.pointers.values()];
      if (points.length < 2) return;
      const center = new THREE.Vector2(
        (points[0].x + points[1].x) / 2,
        (points[0].y + points[1].y) / 2,
      );
      const distance = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
      const dx = center.x - this.gesture.center.x;
      const dy = center.y - this.gesture.center.y;
      this.lookBy(dx, dy, 0.005);
      if (this.gesture.distance > 5 && distance > 5) {
        this.orbit.distance = THREE.MathUtils.clamp(
          this.orbit.distance * (this.gesture.distance / distance),
          1.3,
          36,
        );
      }
      this.gesture.center = center;
      this.gesture.distance = distance;
      this.updateCamera();
      return;
    }

    if (this.gesture?.type === 'orbit') {
      const dx = event.clientX - this.gesture.x;
      const dy = event.clientY - this.gesture.y;
      if (Math.hypot(event.clientX - this.gesture.startX, event.clientY - this.gesture.startY) > 5) this.gesture.moved = true;
      this.gesture.x = event.clientX;
      this.gesture.y = event.clientY;
      this.lookBy(dx, dy, 0.006);
      this.updateCamera();
    }
  }

  onPointerUp(event) {
    if (this.transformPointer !== null && this.transformPointer !== undefined) {
      if (event.pointerId === this.transformPointer) {
        if (event.type === 'pointercancel') this.transformControls.reset();
        this.transformControls.pointerUp(this.transformPointerPosition(event, 0));
        this.transformPointer = null;
        if (this.renderer.domElement.hasPointerCapture?.(event.pointerId)) this.renderer.domElement.releasePointerCapture(event.pointerId);
      }
      return;
    }
    if (this.gesture?.type === 'stroke') this.endStroke();
    const shouldPick = event.type !== 'pointercancel' && this.gesture?.type === 'orbit' && !this.gesture.moved && this.gesture.button === 0;
    this.pointers.delete(event.pointerId);
    if (this.renderer.domElement.hasPointerCapture?.(event.pointerId)) this.renderer.domElement.releasePointerCapture(event.pointerId);

    if (shouldPick) {
      if (this.mode === 'animate') {
        const bone = this.pickBone(event.clientX, event.clientY);
        this.callbacks.onBonePick?.(bone);
      } else {
        const hit = this.raycastModel(event.clientX, event.clientY);
        this.select(hit?.object?.userData?.id ?? null);
      }
    }

    if (this.pointers.size >= 3 && this.gesture?.type === 'three-pan') {
      const points = [...this.pointers.values()].slice(0, 3);
      this.gesture.center.set(points.reduce((sum, p) => sum + p.x, 0) / 3, points.reduce((sum, p) => sum + p.y, 0) / 3);
    } else if (this.pointers.size === 2 && ['multi', 'three-pan'].includes(this.gesture?.type)) {
      const [a, b] = [...this.pointers.values()];
      this.gesture = { type: 'multi', center: new THREE.Vector2((a.x + b.x) / 2, (a.y + b.y) / 2), distance: Math.hypot(a.x - b.x, a.y - b.y) };
    }
    if (this.pointers.size === 1 && ['multi', 'three-pan'].includes(this.gesture?.type)) {
      // Continue orbiting from the remaining finger without a jump or an accidental tap.
      const point = [...this.pointers.values()][0];
      this.gesture = { type: 'orbit', x: point.x, y: point.y, startX: point.x, startY: point.y, moved: true, button: 0 };
    }
    if (this.pointers.size === 0) {
      this.gesture = null;
      if (this.mode !== 'sculpt') this.ring.visible = false;
    }
  }
}
