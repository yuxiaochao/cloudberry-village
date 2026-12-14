import * as THREE from 'three';
import {
  GRID_SIZE,
  ITEM_META,
  type Building,
  type BuildingType,
  type GameState,
  type ItemType,
  type ToolType,
  type Villager,
  type ZoneId,
} from './types';

interface BuildingVisual {
  group: THREE.Group;
  type: BuildingType;
  animPart?: THREE.Object3D;
  progressRing?: THREE.Mesh;
  statusDot?: THREE.Mesh;
  spawnTime: number;
}

interface VillagerVisual {
  group: THREE.Group;
  body: THREE.Group;
  carryAnchor: THREE.Group;
  carryType: ItemType | null;
  turboRing: THREE.Mesh;
}

interface SparkParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

export interface TownSceneCallbacks {
  onTileTap: (x: number, z: number) => void;
  onRoadDrag: (x: number, z: number) => void;
  onVillagerTap: (villagerId: string) => void;
}

function createStorybookSky(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#60a5fa');
  grad.addColorStop(0.38, '#bae6fd');
  grad.addColorStop(0.72, '#fef3c7');
  grad.addColorStop(1.0, '#fde68a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 32, 512);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class TownDioramaScene {
  private container: HTMLElement;
  private callbacks: TownSceneCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;

  private tilesGroup = new THREE.Group();
  private islandBaseGroup = new THREE.Group();
  private roadsGroup = new THREE.Group();
  private cloudsLockGroup = new Map<ZoneId, THREE.Group>();
  private buildingGroup = new THREE.Group();
  private villagerGroup = new THREE.Group();
  private fxGroup = new THREE.Group();
  private skyCloudsGroup = new THREE.Group();
  private balloonGroup = new THREE.Group();
  private pierGroup = new THREE.Group();

  private currentGridSize = GRID_SIZE;

  private cursorMesh: THREE.Mesh;
  private selectedRing: THREE.Mesh;

  private tileMeshes = new Map<string, THREE.Mesh>();
  private roadMeshes = new Map<string, THREE.Group>();
  private buildingVisuals = new Map<string, BuildingVisual>();
  private artTextures = new Map<string, THREE.Texture>();
  private villagerVisuals = new Map<string, VillagerVisual>();
  private particles: SparkParticle[] = [];
  private smokeParticles: SparkParticle[] = [];
  private smokeTimer = 0;

  private raycaster = new THREE.Raycaster();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  private panOffset = new THREE.Vector2(0, 0);
  private zoomLevel = 1.0;
  private baseCamPos = new THREE.Vector3(0, 15.2, 15.0);
  private baseLookAt = new THREE.Vector3(0, 0.7, -1.2);
  private responsiveDistScale = 1.0;

  private activeTool: ToolType = 'select';
  private isPointerDown = false;
  private isPanning = false;
  private lastPointer = new THREE.Vector2();
  private lastDragTile: { x: number; z: number } | null = null;
  private pinchDist = 0;
  private balloonHop = 0;

  private disposed = false;
  private clock = new THREE.Clock();

  constructor(container: HTMLElement, callbacks: TownSceneCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.scene = new THREE.Scene();
    this.scene.background = createStorybookSky();
    this.scene.fog = new THREE.FogExp2('#e0f2fe', 0.012);

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    this.camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 140);
    this.updateResponsiveScale(width, height);
    this.updateCameraTransform();

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    container.appendChild(this.renderer.domElement);

    this.setupLights();
    this.preloadArtTextures();
    this.setupSkyCloudsAndBalloon();
    this.scene.add(this.islandBaseGroup);
    this.setupIslandBase(GRID_SIZE);
    this.setupZoneLockClouds();

    this.cursorMesh = this.createRingMesh('#fde047', 0.44, 0.53);
    this.selectedRing = this.createRingMesh('#38bdf8', 0.48, 0.58);
    this.scene.add(this.cursorMesh, this.selectedRing);

    this.scene.add(
      this.tilesGroup,
      this.roadsGroup,
      this.buildingGroup,
      this.villagerGroup,
      this.fxGroup
    );

    this.bindEvents();
    this.animate();
  }

  private tileToWorld(x: number, z: number): THREE.Vector3 {
    const half = (this.currentGridSize - 1) / 2;
    return new THREE.Vector3((x - half) * 1.15, 0, (z - half) * 1.15);
  }

  private worldToTile(pos: THREE.Vector3): { x: number; z: number } | null {
    const half = (this.currentGridSize - 1) / 2;
    const tx = Math.round(pos.x / 1.15 + half);
    const tz = Math.round(pos.z / 1.15 + half);
    if (tx < 0 || tx >= this.currentGridSize || tz < 0 || tz >= this.currentGridSize) return null;
    return { x: tx, z: tz };
  }

  private setupLights() {
    const hemi = new THREE.HemisphereLight('#ffffff', '#86efac', 1.1);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight('#fffbeb', 1.55);
    sun.position.set(8, 16, 10);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 1024;
    sun.shadow.mapSize.height = 1024;
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 42;
    const d = 9.5;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0005;
    this.scene.add(sun);
  }

  private setupSkyCloudsAndBalloon() {
    const cloudMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.95,
      transparent: true,
      opacity: 0.92,
    });

    const cloudSpots = [
      [-8.5, 0.2, -3.5, 1.1],
      [8.6, 0.4, -2.5, 1.15],
      [-7.8, -0.5, 4.8, 0.9],
      [8.2, -0.7, 4.2, 0.95],
    ];
    for (const [cx, cy, cz, sc] of cloudSpots) {
      const c = this.makeFluffyCloud(cloudMat);
      c.position.set(cx, cy, cz);
      c.scale.setScalar(sc);
      this.skyCloudsGroup.add(c);
    }
    this.scene.add(this.skyCloudsGroup);

    // Cliffside Wooden Pier + Hot-Air Balloon at top-center (-Z)
    const pierGrp = new THREE.Group();
    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.16, 1.8),
      new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.85 })
    );
    deck.receiveShadow = true;
    pierGrp.add(deck);

    // Pier posts & warm lanterns
    const postMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.9 });
    const lanternMat = new THREE.MeshStandardMaterial({
      color: '#fef08a',
      emissive: '#f59e0b',
      emissiveIntensity: 0.9,
    });
    for (const px of [-1.1, 1.1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.7, 6), postMat);
      post.position.set(px, 0.35, -0.7);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), lanternMat);
      lamp.position.set(px, 0.72, -0.7);
      pierGrp.add(post, lamp);
    }
    // Cargo crate on pier
    const crate = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.3, 0.36),
      new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.8 })
    );
    crate.position.set(-0.65, 0.22, 0.2);
    crate.castShadow = true;
    pierGrp.add(crate);

    this.pierGroup = pierGrp;
    this.scene.add(pierGrp);

    this.balloonGroup.position.set(0, 2.7, -6.2);

    const balloonTex = this.artTextures.get('balloon');
    if (balloonTex) {
      const mat = new THREE.SpriteMaterial({
        map: balloonTex,
        transparent: true,
        fog: false,
        toneMapped: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.scale.set(3.5, 3.5, 1);
      this.balloonGroup.add(sprite);
    }

    this.scene.add(this.balloonGroup);
  }

  private preloadArtTextures() {
    const loader = new THREE.TextureLoader();
    const keys = ['wheat_field', 'mill', 'bakery', 'cottage', 'warehouse', 'balloon'];
    for (const k of keys) {
      const tex = loader.load(`./art/${k}.png`);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.generateMipmaps = false;
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      this.artTextures.set(k, tex);
    }
  }

  private makeFluffyCloud(mat: THREE.Material): THREE.Group {
    const c = new THREE.Group();
    const s1 = new THREE.Mesh(new THREE.SphereGeometry(0.85, 12, 10), mat);
    const s2 = new THREE.Mesh(new THREE.SphereGeometry(0.65, 12, 10), mat);
    s2.position.set(0.7, -0.08, 0.08);
    const s3 = new THREE.Mesh(new THREE.SphereGeometry(0.6, 12, 10), mat);
    s3.position.set(-0.68, -0.1, -0.05);
    c.add(s1, s2, s3);
    return c;
  }

  private setupIslandBase(gridSize: number) {
    this.islandBaseGroup.clear();
    this.tilesGroup.clear();
    this.tileMeshes.clear();

    const size = gridSize * 1.15 + 0.9;

    const soil = new THREE.Mesh(
      new THREE.BoxGeometry(size + 0.25, 0.45, size + 0.25),
      new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.9 })
    );
    soil.position.y = -0.46;
    this.islandBaseGroup.add(soil);

    const grass = new THREE.Mesh(
      new THREE.BoxGeometry(size, 0.35, size),
      new THREE.MeshStandardMaterial({ color: '#6ee7b7', roughness: 0.85 })
    );
    grass.position.y = -0.22;
    grass.receiveShadow = true;
    this.islandBaseGroup.add(grass);

    const under = new THREE.Mesh(
      new THREE.CylinderGeometry(size * 0.66, 2.0, 2.6, 8),
      new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.9, flatShading: true })
    );
    under.position.y = -1.95;
    under.rotation.y = Math.PI / 8;
    this.islandBaseGroup.add(under);

    // Position pier & balloon outside north edge
    const northEdge = -(size / 2) - 0.55;
    this.pierGroup.position.set(0, -0.05, northEdge);
    this.balloonGroup.position.set(0, 2.9, northEdge - 0.3);

    // Individual tiles (soft natural meadow variation, no harsh grid)
    const padGeo = new THREE.BoxGeometry(1.11, 0.06, 1.11);
    const flowerColors = ['#f472b6', '#fde047', '#ffffff'];
    for (let z = 0; z < gridSize; z++) {
      for (let x = 0; x < gridSize; x++) {
        const isAlt = (x + z) % 2 === 0;
        const padMat = new THREE.MeshStandardMaterial({
          color: isAlt ? '#86efac' : '#96f2b8',
          roughness: 0.88,
        });
        const pad = new THREE.Mesh(padGeo, padMat);
        const w = this.tileToWorld(x, z);
        pad.position.set(w.x, -0.02, w.z);
        pad.receiveShadow = true;
        this.tilesGroup.add(pad);
        this.tileMeshes.set(`${x},${z}`, pad);

        // Occasional tiny wildflower tuft on outer tiles
        if ((x * 7 + z * 13) % 11 === 0 && (x < 3 || x > gridSize - 4 || z < 3 || z > gridSize - 4)) {
          const fl = new THREE.Mesh(
            new THREE.SphereGeometry(0.055, 6, 6),
            new THREE.MeshBasicMaterial({ color: flowerColors[(x + z) % 3] })
          );
          fl.position.set(w.x + 0.32, 0.03, w.z + 0.28);
          this.tilesGroup.add(fl);
        }
      }
    }
  }

  private setupZoneLockClouds() {
    const cloudMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.95,
      transparent: true,
      opacity: 0.82,
    });

    const centers: Record<Exclude<ZoneId, 'center'>, { x: number; z: number }> = {
      east: { x: 9, z: 5 },
      west: { x: 1, z: 5 },
      south: { x: 5, z: 9 },
      north: { x: 5, z: 1 },
      nw: { x: 1, z: 1 },
      ne: { x: 9, z: 1 },
      sw: { x: 1, z: 9 },
      se: { x: 9, z: 9 },
    };

    for (const [zoneId, c] of Object.entries(centers)) {
      const grp = new THREE.Group();
      const w = this.tileToWorld(c.x, c.z);
      grp.position.set(w.x, 0.32, w.z);

      for (const [ox, oz, sc] of [
        [0, 0, 0.92],
        [-0.75, -0.4, 0.68],
        [0.75, 0.35, 0.68],
        [-0.55, 0.65, 0.6],
      ]) {
        const puff = this.makeFluffyCloud(cloudMat);
        puff.position.set(ox, 0, oz);
        puff.scale.setScalar(sc);
        grp.add(puff);
      }

      // Cute wooden signpost + pennant flag
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.065, 0.72, 6),
        new THREE.MeshStandardMaterial({ color: '#92400e' })
      );
      post.position.y = 0.42;
      const flag = new THREE.Mesh(
        new THREE.ConeGeometry(0.22, 0.46, 4),
        new THREE.MeshStandardMaterial({ color: '#f59e0b', emissive: '#d97706', emissiveIntensity: 0.2 })
      );
      flag.rotation.z = -Math.PI / 2;
      flag.position.set(0.22, 0.68, 0);
      grp.add(post, flag);

      this.scene.add(grp);
      this.cloudsLockGroup.set(zoneId as ZoneId, grp);
    }
  }

  private createPineTree(): THREE.Group {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.13, 0.4, 7),
      new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.85 })
    );
    trunk.position.y = 0.2;
    trunk.castShadow = true;

    const leafMat = new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.75 });
    const c1 = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.65, 7), leafMat);
    c1.position.y = 0.62;
    c1.castShadow = true;
    const c2 = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.5, 7), leafMat);
    c2.position.y = 0.95;
    c2.castShadow = true;

    g.add(trunk, c1, c2);
    return g;
  }

  private createRingMesh(color: string, inner: number, outer: number): THREE.Mesh {
    const mesh = new THREE.Mesh(
      new THREE.RingGeometry(inner, outer, 4),
      new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.92 })
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = Math.PI / 4;
    mesh.position.y = 0.04;
    mesh.visible = false;
    return mesh;
  }

  setSelectedTile(tile: { x: number; z: number } | null) {
    if (!tile) {
      this.selectedRing.visible = false;
      return;
    }
    const w = this.tileToWorld(tile.x, tile.z);
    this.selectedRing.position.set(w.x, 0.05, w.z);
    this.selectedRing.visible = true;
  }

  triggerBalloonHop() {
    this.balloonHop = 1.0;
    this.spawnBurstAt(this.balloonGroup.position.clone().add(new THREE.Vector3(0, -1.5, 0)), 0xfde047);
  }

  private createRoadMesh(x: number, z: number): THREE.Group {
    const g = new THREE.Group();
    const w = this.tileToWorld(x, z);
    g.position.set(w.x, 0.02, w.z);

    const base = new THREE.Mesh(
      new THREE.BoxGeometry(0.94, 0.04, 0.94),
      new THREE.MeshStandardMaterial({ color: '#e7e5e4', roughness: 0.9 })
    );
    base.receiveShadow = true;
    g.add(base);

    const stoneMat = new THREE.MeshStandardMaterial({ color: '#d6d3d1', roughness: 0.85 });
    for (const [sx, sz, r] of [
      [-0.22, -0.2, 0.16],
      [0.2, -0.18, 0.14],
      [-0.16, 0.22, 0.15],
      [0.22, 0.2, 0.17],
    ]) {
      const pebble = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.04, 7), stoneMat);
      pebble.position.set(sx, 0.025, sz);
      g.add(pebble);
    }
    return g;
  }

  private createBuildingMesh(b: Building): BuildingVisual {
    const group = new THREE.Group();
    const w = this.tileToWorld(b.x, b.z);
    group.position.set(w.x, 0, w.z);

    let animPart: THREE.Object3D | undefined;

    const artTex = this.artTextures.get(b.type);
    if (artTex) {
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: artTex,
          transparent: true,
          fog: false,
          toneMapped: false,
        })
      );
      sprite.center.set(0.5, 0.0);
      const sc = b.type === 'wheat_field' ? 1.32 : 1.44;
      sprite.scale.set(sc, sc, 1);
      // Shift +Z so the bottom diamond corner sits flush on the tile's front-center!
      sprite.position.set(0, 0.01, 0.34);
      group.add(sprite);
    } else if (b.type === 'warehouse') {
      const walls = new THREE.Mesh(
        new THREE.BoxGeometry(0.88, 0.5, 0.8),
        new THREE.MeshStandardMaterial({ color: '#fef3c7', roughness: 0.72 })
      );
      walls.position.y = 0.25;
      walls.castShadow = true;
      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(0.76, 0.48, 4),
        new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.55 })
      );
      roof.position.y = 0.72;
      roof.rotation.y = Math.PI / 4;
      roof.castShadow = true;
      const door = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.3, 0.06),
        new THREE.MeshStandardMaterial({ color: '#78350f' })
      );
      door.position.set(0, 0.15, 0.41);
      const winMat = new THREE.MeshStandardMaterial({
        color: '#fef08a',
        emissive: '#f59e0b',
        emissiveIntensity: 0.5,
      });
      const w1 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.05), winMat);
      w1.position.set(-0.26, 0.3, 0.41);
      const w2 = w1.clone();
      w2.position.set(0.26, 0.3, 0.41);
      const crate = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.18, 0.18),
        new THREE.MeshStandardMaterial({ color: '#d97706' })
      );
      crate.position.set(0.36, 0.09, 0.38);
      group.add(walls, roof, door, w1, w2, crate);
    } else if (b.type === 'cottage') {
      // Detailed Mushroom Cottage with window, door & chimney
      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.37, 0.42, 12),
        new THREE.MeshStandardMaterial({ color: '#fffbeb', roughness: 0.75 })
      );
      stem.position.y = 0.21;
      stem.castShadow = true;
      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(0.5, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2),
        new THREE.MeshStandardMaterial({ color: '#fb7185', roughness: 0.52 })
      );
      cap.position.y = 0.4;
      cap.castShadow = true;
      const spotMat = new THREE.MeshStandardMaterial({ color: '#ffffff' });
      for (const [sx, sy, sz, sr] of [
        [0.2, 0.68, 0.2, 0.1],
        [-0.22, 0.64, 0.16, 0.08],
        [0.04, 0.76, -0.2, 0.09],
      ]) {
        const spot = new THREE.Mesh(new THREE.SphereGeometry(sr, 8, 8), spotMat);
        spot.position.set(sx, sy, sz);
        group.add(spot);
      }
      const door = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 0.24, 0.06),
        new THREE.MeshStandardMaterial({ color: '#92400e' })
      );
      door.position.set(0, 0.12, 0.35);
      const chim = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.07, 0.24, 6),
        new THREE.MeshStandardMaterial({ color: '#cbd5e1' })
      );
      chim.position.set(-0.2, 0.72, -0.15);
      group.add(stem, cap, door, chim);
    } else if (b.type === 'wheat_field') {
      const soil = new THREE.Mesh(
        new THREE.BoxGeometry(0.94, 0.09, 0.94),
        new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.9 })
      );
      soil.position.y = 0.045;
      group.add(soil);
      // Corner fence posts
      const postMat = new THREE.MeshStandardMaterial({ color: '#b45309' });
      for (const [fx, fz] of [
        [-0.44, -0.44],
        [0.44, -0.44],
        [-0.44, 0.44],
        [0.44, 0.44],
      ]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.24, 5), postMat);
        post.position.set(fx, 0.14, fz);
        group.add(post);
      }
      const wheatGroup = new THREE.Group();
      const wheatMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.55 });
      for (let ix = -1; ix <= 1; ix++) {
        for (let iz = -1; iz <= 1; iz++) {
          const stalk = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.44, 6), wheatMat);
          stalk.position.set(ix * 0.25, 0.27, iz * 0.25);
          stalk.castShadow = true;
          wheatGroup.add(stalk);
        }
      }
      group.add(wheatGroup);
      animPart = wheatGroup;
    } else if (b.type === 'mill') {
      const tower = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.36, 0.78, 12),
        new THREE.MeshStandardMaterial({ color: '#fffbeb', roughness: 0.7 })
      );
      tower.position.y = 0.39;
      tower.castShadow = true;
      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(0.3, 0.26, 12),
        new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.5 })
      );
      roof.position.y = 0.9;
      const hub = new THREE.Group();
      hub.position.set(0, 0.68, 0.28);
      const bladeMat = new THREE.MeshStandardMaterial({ color: '#fde047', roughness: 0.5 });
      for (let i = 0; i < 4; i++) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.42, 0.04), bladeMat);
        const a = (i * Math.PI) / 2;
        blade.position.set(Math.cos(a) * 0.24, Math.sin(a) * 0.24, 0);
        blade.rotation.z = a + Math.PI / 2;
        hub.add(blade);
      }
      group.add(tower, roof, hub);
      animPart = hub;
    } else if (b.type === 'bakery') {
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(0.84, 0.46, 0.8),
        new THREE.MeshStandardMaterial({ color: '#fef3c7', roughness: 0.7 })
      );
      body.position.y = 0.23;
      body.castShadow = true;
      const roof = new THREE.Mesh(
        new THREE.BoxGeometry(0.92, 0.18, 0.88),
        new THREE.MeshStandardMaterial({ color: '#fb923c', roughness: 0.55 })
      );
      roof.position.y = 0.52;
      roof.castShadow = true;
      const chimney = new THREE.Mesh(
        new THREE.CylinderGeometry(0.09, 0.11, 0.28, 8),
        new THREE.MeshStandardMaterial({ color: '#ef4444' })
      );
      chimney.position.set(0.24, 0.7, -0.2);
      const sign = new THREE.Mesh(
        new THREE.TorusGeometry(0.13, 0.05, 8, 12, Math.PI * 1.3),
        new THREE.MeshStandardMaterial({ color: '#f59e0b' })
      );
      sign.position.set(0, 0.34, 0.42);
      group.add(body, roof, chimney, sign);
    } else if (b.type === 'lumber_camp') {
      const t1 = this.createPineTree();
      t1.scale.setScalar(0.8);
      t1.position.set(-0.22, 0, -0.18);
      const t2 = this.createPineTree();
      t2.scale.setScalar(0.68);
      t2.position.set(0.22, 0, -0.2);
      const logMat = new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.85 });
      for (let i = 0; i < 3; i++) {
        const log = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.42, 8), logMat);
        log.rotation.z = Math.PI / 2;
        log.position.set(0, 0.08 + (i === 2 ? 0.12 : 0), 0.22 + (i === 1 ? 0.14 : 0));
        group.add(log);
      }
      group.add(t1, t2);
    } else if (b.type === 'carpenter') {
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(0.84, 0.44, 0.8),
        new THREE.MeshStandardMaterial({ color: '#fed7aa', roughness: 0.7 })
      );
      body.position.y = 0.22;
      body.castShadow = true;
      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(0.66, 0.38, 4),
        new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.7 })
      );
      roof.position.y = 0.62;
      roof.rotation.y = Math.PI / 4;
      group.add(body, roof);
    } else if (b.type === 'berry_orchard') {
      const bushMat = new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.75 });
      const berryMat = new THREE.MeshStandardMaterial({ color: '#fb7185', emissive: '#e11d48', emissiveIntensity: 0.25 });
      for (const [bx, bz] of [
        [-0.22, -0.18],
        [0.22, -0.18],
        [0, 0.2],
      ]) {
        const bush = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), bushMat);
        bush.position.set(bx, 0.2, bz);
        bush.castShadow = true;
        const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 6), berryMat);
        b1.position.set(bx + 0.12, 0.28, bz + 0.14);
        group.add(bush, b1);
      }
    } else if (b.type === 'jam_house') {
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(0.36, 0.4, 0.42, 12),
        new THREE.MeshStandardMaterial({ color: '#ffe4e6', roughness: 0.65 })
      );
      body.position.y = 0.21;
      body.castShadow = true;
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.38, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2),
        new THREE.MeshStandardMaterial({ color: '#f43f5e', roughness: 0.45 })
      );
      dome.position.y = 0.42;
      group.add(body, dome);
    } else if (b.type === 'clock_tower') {
      const tower = new THREE.Mesh(
        new THREE.BoxGeometry(0.54, 1.15, 0.54),
        new THREE.MeshStandardMaterial({ color: '#fffbeb', roughness: 0.65 })
      );
      tower.position.y = 0.58;
      tower.castShadow = true;
      const spire = new THREE.Mesh(
        new THREE.ConeGeometry(0.42, 0.55, 4),
        new THREE.MeshStandardMaterial({ color: '#3b82f6', roughness: 0.4 })
      );
      spire.position.y = 1.42;
      spire.rotation.y = Math.PI / 4;
      const clockFace = new THREE.Mesh(
        new THREE.CircleGeometry(0.16, 14),
        new THREE.MeshBasicMaterial({ color: '#fde047' })
      );
      clockFace.position.set(0, 0.88, 0.28);
      group.add(tower, spire, clockFace);
    } else if (b.type === 'flowerbed') {
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.76, 0.12, 0.76),
        new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.85 })
      );
      box.position.y = 0.06;
      group.add(box);
      const cols = ['#f472b6', '#fde047', '#fb7185', '#c084fc'];
      for (let i = 0; i < 4; i++) {
        const fl = new THREE.Mesh(
          new THREE.SphereGeometry(0.1, 8, 6),
          new THREE.MeshStandardMaterial({ color: cols[i] })
        );
        fl.position.set((i % 2 === 0 ? -0.18 : 0.18), 0.2, (i < 2 ? -0.18 : 0.18));
        group.add(fl);
      }
    }

    // Progress ring & status dot
    if (b.type !== 'warehouse' && b.type !== 'cottage' && b.type !== 'flowerbed' && b.type !== 'clock_tower') {
      const pRing = new THREE.Mesh(
        new THREE.RingGeometry(0.42, 0.49, 24),
        new THREE.MeshBasicMaterial({ color: '#fde047', side: THREE.DoubleSide, transparent: true, opacity: 0 })
      );
      pRing.rotation.x = -Math.PI / 2;
      pRing.position.y = 0.04;
      group.add(pRing);

      const dot = new THREE.Mesh(
        new THREE.SphereGeometry(0.08, 10, 8),
        new THREE.MeshBasicMaterial({ color: '#4ade80' })
      );
      dot.position.set(0.32, 0.88, 0.32);
      group.add(dot);

      return { group, type: b.type, animPart, progressRing: pRing, statusDot: dot, spawnTime: performance.now() };
    }

    return { group, type: b.type, animPart, spawnTime: performance.now() };
  }

  private createVillagerVisual(v: Villager): VillagerVisual {
    const group = new THREE.Group();
    const w = this.tileToWorld(v.x, v.z);
    group.position.set(w.x, 0, w.z);

    const body = new THREE.Group();
    const torso = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.16, 0.18, 6, 10),
      new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.7 })
    );
    torso.position.y = 0.24;
    torso.castShadow = true;

    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 12, 10),
      new THREE.MeshStandardMaterial({ color: '#fed7aa', roughness: 0.65 })
    );
    head.position.y = 0.5;
    head.castShadow = true;

    const hat = new THREE.Mesh(
      new THREE.ConeGeometry(0.18, 0.18, 10),
      new THREE.MeshStandardMaterial({ color: v.hatColor, roughness: 0.6 })
    );
    hat.position.y = 0.66;

    const eyeMat = new THREE.MeshBasicMaterial({ color: '#1e293b' });
    const e1 = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 6), eyeMat);
    e1.position.set(-0.055, 0.51, 0.14);
    const e2 = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 6), eyeMat);
    e2.position.set(0.055, 0.51, 0.14);

    body.add(torso, head, hat, e1, e2);
    group.add(body);

    const carryAnchor = new THREE.Group();
    carryAnchor.position.set(0, 0.85, 0.12);
    group.add(carryAnchor);

    const turboRing = new THREE.Mesh(
      new THREE.RingGeometry(0.24, 0.31, 16),
      new THREE.MeshBasicMaterial({ color: '#fb7185', side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
    );
    turboRing.rotation.x = -Math.PI / 2;
    turboRing.position.y = 0.03;
    turboRing.visible = false;
    group.add(turboRing);

    return { group, body, carryAnchor, carryType: null, turboRing };
  }

  private createCarryProp(item: ItemType): THREE.Mesh {
    const color = ITEM_META[item].color;
    return new THREE.Mesh(
      new THREE.SphereGeometry(0.13, 10, 8),
      new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.25, roughness: 0.45 })
    );
  }

  syncState(state: GameState) {
    if (state.gridSize !== this.currentGridSize) {
      this.currentGridSize = state.gridSize;
      this.setupIslandBase(state.gridSize);
      this.roadsGroup.clear();
      this.roadMeshes.clear();
      this.buildingGroup.clear();
      this.buildingVisuals.clear();
      this.updateCameraTransform();
    }

    // 1. Update locked cloud visibility
    for (const [zoneId, grp] of this.cloudsLockGroup.entries()) {
      grp.visible = !state.unlockedZones[zoneId];
    }

    // 2. Sync roads
    const activeRoads = new Set<string>();
    const activeBuildings = new Set<string>();

    for (let z = 0; z < state.gridSize; z++) {
      for (let x = 0; x < state.gridSize; x++) {
        const tile = state.tiles[z][x];
        const key = `${x},${z}`;

        if (tile.road) {
          activeRoads.add(key);
          if (!this.roadMeshes.has(key)) {
            const rm = this.createRoadMesh(x, z);
            this.roadMeshes.set(key, rm);
            this.roadsGroup.add(rm);
          }
        }

        if (tile.building) {
          const b = tile.building;
          activeBuildings.add(b.id);
          let vis = this.buildingVisuals.get(b.id);
          if (!vis) {
            vis = this.createBuildingMesh(b);
            this.buildingVisuals.set(b.id, vis);
            this.buildingGroup.add(vis.group);
          }
          if (vis.progressRing) {
            const mat = vis.progressRing.material as THREE.MeshBasicMaterial;
            mat.opacity = b.progress > 0.02 ? 0.8 : 0;
          }
          if (vis.statusDot) {
            const mat = vis.statusDot.material as THREE.MeshBasicMaterial;
            if (b.statusHint === 'working') mat.color.set('#22c55e');
            else if (b.statusHint === 'ready') mat.color.set('#fde047');
            else mat.color.set('#fb7185');
          }
        }
      }
    }

    for (const [k, rm] of this.roadMeshes.entries()) {
      if (!activeRoads.has(k)) {
        this.roadsGroup.remove(rm);
        this.roadMeshes.delete(k);
      }
    }
    for (const [id, vis] of this.buildingVisuals.entries()) {
      if (!activeBuildings.has(id)) {
        this.buildingGroup.remove(vis.group);
        this.buildingVisuals.delete(id);
      }
    }

    // 3. Sync villagers
    const activeVillagers = new Set<string>();
    const now = performance.now();
    for (const v of state.villagers) {
      activeVillagers.add(v.id);
      let vis = this.villagerVisuals.get(v.id);
      if (!vis) {
        vis = this.createVillagerVisual(v);
        this.villagerVisuals.set(v.id, vis);
        this.villagerGroup.add(vis.group);
      }

      const targetW = this.tileToWorld(v.x, v.z);
      const dx = targetW.x - vis.group.position.x;
      const dz = targetW.z - vis.group.position.z;
      if (Math.hypot(dx, dz) > 0.005) {
        vis.body.rotation.y = Math.atan2(dx, dz);
        vis.body.position.y = Math.abs(Math.sin(now * 0.012)) * 0.09;
      } else {
        vis.body.position.y = 0;
      }
      vis.group.position.set(targetW.x, 0, targetW.z);

      vis.turboRing.visible = v.turboUntil > now;

      const shownCarry = v.state === 'to_deliver' ? v.carrying : null;
      if (vis.carryType !== shownCarry) {
        vis.carryAnchor.clear();
        vis.carryType = shownCarry;
        if (shownCarry) {
          vis.carryAnchor.add(this.createCarryProp(shownCarry));
        }
      }
    }

    for (const [id, vis] of this.villagerVisuals.entries()) {
      if (!activeVillagers.has(id)) {
        this.villagerGroup.remove(vis.group);
        this.villagerVisuals.delete(id);
      }
    }
  }

  spawnBurst(x: number, z: number, colorHex: string) {
    const origin = this.tileToWorld(x, z);
    origin.y = 0.45;
    this.spawnBurstAt(origin, new THREE.Color(colorHex).getHex());
  }

  private spawnBurstAt(origin: THREE.Vector3, color: number) {
    const geo = new THREE.SphereGeometry(0.08, 8, 6);
    for (let i = 0; i < 8; i++) {
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(origin);
      this.fxGroup.add(mesh);
      const angle = (i / 8) * Math.PI * 2 + Math.random() * 0.4;
      const speed = 1.5 + Math.random() * 1.4;
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(Math.cos(angle) * speed, 2.0 + Math.random() * 1.5, Math.sin(angle) * speed),
        life: 0,
        maxLife: 0.5 + Math.random() * 0.2,
      });
    }
  }

  setTool(tool: ToolType) {
    this.activeTool = tool;
  }

  adjustZoom(delta: number) {
    this.zoomLevel = Math.max(0.75, Math.min(1.5, this.zoomLevel + delta));
    this.updateCameraTransform();
  }

  getBuildingScreenPos(gx: number, gz: number): { left: number; top: number; visible: boolean } {
    const w = this.tileToWorld(gx, gz);
    w.y = 1.38;
    w.project(this.camera);
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    const visible = w.z >= -1 && w.z <= 1;
    return {
      left: (w.x * 0.5 + 0.5) * width,
      top: (-w.y * 0.5 + 0.5) * height,
      visible,
    };
  }

  private updateResponsiveScale(width: number, height: number) {
    const aspect = width / Math.max(1, height);
    this.responsiveDistScale = aspect < 0.85 ? Math.min(1.82, 0.85 / Math.max(0.38, aspect)) : 1.0;
  }

  private updateCameraTransform() {
    const sizeScale = this.currentGridSize / GRID_SIZE;
    const invZoom = (this.responsiveDistScale * sizeScale) / this.zoomLevel;
    this.camera.position.set(
      this.baseCamPos.x * invZoom + this.panOffset.x,
      this.baseCamPos.y * invZoom,
      this.baseCamPos.z * invZoom + this.panOffset.y
    );
    this.camera.lookAt(
      this.baseLookAt.x + this.panOffset.x,
      this.baseLookAt.y,
      this.baseLookAt.z + this.panOffset.y
    );
  }

  private getTileFromClientPos(clientX: number, clientY: number): { x: number; z: number } | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(this.groundPlane, hit)) {
      return this.worldToTile(hit);
    }
    return null;
  }

  private tryHitVillager(clientX: number, clientY: number): string | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(this.groundPlane, hit)) return null;

    for (const [id, vis] of this.villagerVisuals.entries()) {
      if (vis.group.position.distanceTo(hit) < 0.55) {
        return id;
      }
    }
    return null;
  }

  private updateCursor(clientX: number, clientY: number) {
    const tile = this.getTileFromClientPos(clientX, clientY);
    if (!tile) {
      this.cursorMesh.visible = false;
      return;
    }
    const w = this.tileToWorld(tile.x, tile.z);
    this.cursorMesh.position.set(w.x, 0.04, w.z);
    this.cursorMesh.visible = true;
    const mat = this.cursorMesh.material as THREE.MeshBasicMaterial;
    mat.color.set(this.activeTool === 'eraser' ? '#fb7185' : '#fde047');
  }

  private bindEvents() {
    const dom = this.renderer.domElement;

    const onPointerDown = (e: PointerEvent) => {
      this.isPointerDown = true;
      this.lastPointer.set(e.clientX, e.clientY);
      this.updateCursor(e.clientX, e.clientY);

      if (this.activeTool === 'select') {
        const vid = this.tryHitVillager(e.clientX, e.clientY);
        if (vid) {
          this.callbacks.onVillagerTap(vid);
          return;
        }
      }

      const tile = this.getTileFromClientPos(e.clientX, e.clientY);
      if (this.activeTool === 'pan' || !tile) {
        this.isPanning = true;
        this.lastDragTile = null;
        return;
      }

      this.isPanning = false;
      this.lastDragTile = tile;
      this.callbacks.onTileTap(tile.x, tile.z);
    };

    const onPointerMove = (e: PointerEvent) => {
      this.updateCursor(e.clientX, e.clientY);
      if (!this.isPointerDown) return;

      if (this.isPanning || this.activeTool === 'pan') {
        const dx = (e.clientX - this.lastPointer.x) * 0.022;
        const dy = (e.clientY - this.lastPointer.y) * 0.022;
        this.panOffset.x = Math.max(-4.0, Math.min(4.0, this.panOffset.x - dx));
        this.panOffset.y = Math.max(-3.5, Math.min(3.5, this.panOffset.y - dy));
        this.lastPointer.set(e.clientX, e.clientY);
        this.updateCameraTransform();
        return;
      }

      if (this.activeTool === 'road' || this.activeTool === 'eraser') {
        const tile = this.getTileFromClientPos(e.clientX, e.clientY);
        if (tile && this.lastDragTile && (tile.x !== this.lastDragTile.x || tile.z !== this.lastDragTile.z)) {
          if (this.activeTool === 'road') this.callbacks.onRoadDrag(tile.x, tile.z);
          else this.callbacks.onTileTap(tile.x, tile.z);
          this.lastDragTile = tile;
        }
      }
    };

    const onPointerUp = () => {
      this.isPointerDown = false;
      this.isPanning = false;
      this.lastDragTile = null;
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      this.adjustZoom(e.deltaY > 0 ? -0.08 : 0.08);
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        this.pinchDist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2 && this.pinchDist > 0) {
        const dist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
        this.adjustZoom((dist - this.pinchDist) * 0.003);
        this.pinchDist = dist;
      }
    };

    const onResize = () => {
      if (this.disposed) return;
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.updateResponsiveScale(w, h);
      this.updateCameraTransform();
      this.renderer.setSize(w, h);
    };

    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('wheel', onWheel, { passive: false });
    dom.addEventListener('touchstart', onTouchStart, { passive: true });
    dom.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('resize', onResize);

    this.cleanupEvents = () => {
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('wheel', onWheel);
      dom.removeEventListener('touchstart', onTouchStart);
      dom.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('resize', onResize);
    };
  }

  private cleanupEvents: () => void = () => {};

  private animate = () => {
    if (this.disposed) return;
    requestAnimationFrame(this.animate);

    const dt = Math.min(0.05, this.clock.getDelta());
    const now = performance.now();

    // Gentle Hot-Air Balloon bob + hop on delivery
    if (this.balloonHop > 0) {
      this.balloonHop = Math.max(0, this.balloonHop - dt * 1.4);
    }
    this.balloonGroup.position.y =
      2.75 + Math.sin(now * 0.002) * 0.16 + Math.sin(this.balloonHop * Math.PI) * 0.75;

    this.skyCloudsGroup.children.forEach((c, i) => {
      c.position.y += Math.sin(now * 0.0012 + i * 1.4) * 0.0015;
    });

    for (const grp of this.cloudsLockGroup.values()) {
      if (grp.visible) {
        grp.position.y = 0.45 + Math.sin(now * 0.002 + grp.position.x) * 0.08;
      }
    }

    for (const vis of this.buildingVisuals.values()) {
      const age = (now - vis.spawnTime) / 1000;
      if (age < 0.28) {
        const s = Math.sin((age / 0.28) * Math.PI * 0.5);
        const bounce = 1 + Math.sin((age / 0.28) * Math.PI) * 0.18;
        vis.group.scale.set(s * bounce, s / bounce, s * bounce);
      } else {
        vis.group.scale.set(1, 1, 1);
      }

      if (vis.animPart) {
        if (vis.type === 'mill') vis.animPart.rotation.z -= dt * 2.4;
        else if (vis.type === 'wheat_field') {
          vis.animPart.rotation.z = Math.sin(now * 0.003 + vis.group.position.x) * 0.06;
        }
      }
    }

    // Gentle chimney smoke puffs from working bakeries/workshops
    this.smokeTimer += dt;
    if (this.smokeTimer > 0.45) {
      this.smokeTimer = 0;
      for (const vis of this.buildingVisuals.values()) {
        if (vis.type === 'bakery' || vis.type === 'cottage' || vis.type === 'jam_house') {
          const puff = new THREE.Mesh(
            new THREE.SphereGeometry(0.08, 6, 6),
            new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.65 })
          );
          puff.position.set(vis.group.position.x + 0.15, 0.92, vis.group.position.z - 0.12);
          this.fxGroup.add(puff);
          this.smokeParticles.push({
            mesh: puff,
            vel: new THREE.Vector3((Math.random() - 0.5) * 0.15, 0.75, (Math.random() - 0.5) * 0.15),
            life: 0,
            maxLife: 1.1,
          });
        }
      }
    }

    for (let i = this.smokeParticles.length - 1; i >= 0; i--) {
      const sp = this.smokeParticles[i];
      sp.life += dt;
      if (sp.life >= sp.maxLife) {
        this.fxGroup.remove(sp.mesh);
        this.smokeParticles.splice(i, 1);
      } else {
        sp.mesh.position.addScaledVector(sp.vel, dt);
        const r = sp.life / sp.maxLife;
        sp.mesh.scale.setScalar(1 + r * 1.1);
        (sp.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - r) * 0.65;
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const sp = this.particles[i];
      sp.life += dt;
      if (sp.life >= sp.maxLife) {
        this.fxGroup.remove(sp.mesh);
        this.particles.splice(i, 1);
      } else {
        sp.vel.y -= dt * 6.5;
        sp.mesh.position.addScaledVector(sp.vel, dt);
        const ratio = 1 - sp.life / sp.maxLife;
        sp.mesh.scale.setScalar(ratio);
        (sp.mesh.material as THREE.MeshBasicMaterial).opacity = ratio;
      }
    }

    this.renderer.render(this.scene, this.camera);
  };

  dispose() {
    this.disposed = true;
    this.cleanupEvents();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
