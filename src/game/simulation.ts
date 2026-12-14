import {
  BUILDING_META,
  BUILDING_RECIPES,
  GRID_SIZE,
  ITEM_META,
  ZONES,
  type BalloonOrder,
  type Building,
  type BuildingType,
  type BurstEvent,
  type GameState,
  type ItemType,
  type TileData,
  type Villager,
  type VillagerRole,
  type ZoneId,
} from './types';

let uid = 1;
export function genId(prefix = 'id'): string {
  uid += 1;
  return `${prefix}_${uid}_${Math.random().toString(36).slice(2, 5)}`;
}

const VILLAGER_NAMES = ['小团子', '麦兜', '糖豆', '松果', '莓果酱', '布丁', '泡芙', '核桃', '奶昔', '糯米', '曲奇', '可可'];
const ROLE_HATS: Record<VillagerRole, string> = {
  farmer: '#facc15',
  baker: '#ffffff',
  carpenter: '#fb923c',
  porter: '#38bdf8',
};

function getTileZone(x: number, z: number): ZoneId | null {
  if (x >= 3 && x <= 7 && z >= 3 && z <= 7) return 'center';
  if (x >= 8 && x <= 10 && z >= 3 && z <= 7) return 'east';
  if (x >= 0 && x <= 2 && z >= 3 && z <= 7) return 'west';
  if (x >= 3 && x <= 7 && z >= 8 && z <= 10) return 'south';
  if (x >= 3 && x <= 7 && z >= 0 && z <= 2) return 'north';
  if (x >= 0 && x <= 2 && z >= 0 && z <= 2) return 'nw';
  if (x >= 8 && x <= 10 && z >= 0 && z <= 2) return 'ne';
  if (x >= 0 && x <= 2 && z >= 8 && z <= 10) return 'sw';
  if (x >= 8 && x <= 10 && z >= 8 && z <= 10) return 'se';
  return null;
}

function makeBuilding(type: BuildingType, x: number, z: number): Building {
  return {
    id: genId('bld'),
    type,
    x,
    z,
    progress: 0,
    inputs: {},
    outputs: {},
    recipeIndex: 0,
    assignedWorkerId: null,
    statusHint: 'idle',
  };
}

function makeVillager(x: number, z: number, index: number, role: VillagerRole = 'porter'): Villager {
  return {
    id: genId('vil'),
    name: VILLAGER_NAMES[index % VILLAGER_NAMES.length],
    x,
    z,
    targetX: x,
    targetZ: z,
    path: [],
    state: 'idle',
    role,
    carrying: null,
    jobBuildingId: null,
    sourceBuildingId: null,
    destBuildingId: null,
    actionTimer: 0,
    stamina: 4,
    turboUntil: 0,
    hatColor: ROLE_HATS[role],
  };
}

export function generateOrder(state: GameState, isExpress = false): BalloonOrder {
  const pool: ItemType[] = ['wheat', 'flour', 'croissant'];
  if (state.unlockedZones.west) pool.push('wood', 'chair');
  if (state.unlockedZones.south) pool.push('berry', 'jam', 'pie');

  const item1 = pool[Math.floor(Math.random() * pool.length)];
  const qty1 = item1 === 'wheat' || item1 === 'wood' ? 2 : isExpress ? 2 : 1;
  const reqs: Partial<Record<ItemType, number>> = { [item1]: qty1 };

  let value = ITEM_META[item1].price * qty1;
  if (isExpress || Math.random() < 0.4) {
    const item2 = pool[Math.floor(Math.random() * pool.length)];
    if (item2 !== item1) {
      reqs[item2] = 1;
      value += ITEM_META[item2].price;
    }
  }

  const mult = isExpress ? 1.8 : 1.35;
  return {
    id: genId('ord'),
    reqs,
    rewardCoins: Math.round(value * mult) + 8,
    rewardStars: Math.max(3, Math.round(value * 0.35)),
    isExpress,
  };
}

export function createInitialGameState(): GameState {
  const tiles: TileData[][] = [];
  for (let z = 0; z < GRID_SIZE; z++) {
    const row: TileData[] = [];
    for (let x = 0; x < GRID_SIZE; x++) {
      row.push({
        x,
        z,
        zone: getTileZone(x, z),
        road: z === 5 && x >= 4 && x <= 6,
        building: null,
      });
    }
    tiles.push(row);
  }

  tiles[4][5].building = makeBuilding('warehouse', 5, 4);
  tiles[4][4].building = makeBuilding('cottage', 4, 4);
  tiles[6][4].building = makeBuilding('wheat_field', 4, 6);
  tiles[6][5].building = makeBuilding('mill', 5, 6);
  tiles[6][6].building = makeBuilding('bakery', 6, 6);

  const state: GameState = {
    gridSize: GRID_SIZE,
    expandLevel: 0,
    tiles,
    unlockedZones: {
      center: true,
      east: false,
      west: false,
      south: false,
      north: false,
      nw: false,
      ne: false,
      sw: false,
      se: false,
    },
    villagers: [
      makeVillager(4, 5, 0, 'farmer'),
      makeVillager(5, 5, 1, 'baker'),
      makeVillager(6, 5, 2, 'porter'),
    ],
    maxVillagers: 3,
    coins: 75,
    stars: 0,
    townLevel: 1,
    warehouse: {
      wheat: 2,
      flour: 1,
      croissant: 1,
      wood: 0,
      chair: 0,
      berry: 0,
      jam: 0,
      pie: 0,
    },
    orders: [],
    muted: false,
  };

  state.orders = [
    { id: genId('ord'), reqs: { croissant: 1 }, rewardCoins: 30, rewardStars: 6 },
    { id: genId('ord'), reqs: { flour: 1, wheat: 1 }, rewardCoins: 24, rewardStars: 5 },
    { id: genId('ord'), reqs: { croissant: 2 }, rewardCoins: 58, rewardStars: 11, isExpress: true },
  ];

  return state;
}

export function isTileUnlocked(state: GameState, x: number, z: number): boolean {
  const tile = state.tiles[z]?.[x];
  if (!tile || !tile.zone) return false;
  return state.unlockedZones[tile.zone];
}

export function placeRoad(state: GameState, x: number, z: number): boolean {
  if (!isTileUnlocked(state, x, z)) return false;
  const tile = state.tiles[z][x];
  if (tile.road || tile.building) return false;
  tile.road = true;
  return true;
}

export function placeBuilding(
  state: GameState,
  type: BuildingType,
  x: number,
  z: number
): { ok: boolean; reason?: string } {
  if (!isTileUnlocked(state, x, z)) return { ok: false, reason: 'locked_zone' };
  const tile = state.tiles[z][x];
  if (tile.building) return { ok: false, reason: 'occupied' };

  const meta = BUILDING_META[type];
  if (meta.requiredZone && !state.unlockedZones[meta.requiredZone]) {
    return { ok: false, reason: 'zone_required' };
  }
  if (state.coins < meta.costCoins) return { ok: false, reason: 'no_coins' };

  state.coins -= meta.costCoins;
  tile.road = false;
  tile.building = makeBuilding(type, x, z);

  if (type === 'cottage') {
    state.maxVillagers += 2;
    for (let i = 0; i < 2; i++) {
      const roles: VillagerRole[] = ['farmer', 'baker', 'carpenter', 'porter'];
      const idx = state.villagers.length;
      state.villagers.push(makeVillager(x, z, idx, roles[idx % roles.length]));
    }
  }

  return { ok: true };
}

export function removeBuildingOrRoad(state: GameState, x: number, z: number): boolean {
  const tile = state.tiles[z]?.[x];
  if (!tile) return false;
  if (tile.building) {
    if (!BUILDING_META[tile.building.type].removable) return false;
    state.coins += BUILDING_META[tile.building.type].costCoins;
    if (tile.building.type === 'cottage') {
      state.maxVillagers = Math.max(2, state.maxVillagers - 2);
      while (state.villagers.length > state.maxVillagers) {
        state.villagers.pop();
      }
    }
    tile.building = null;
    return true;
  }
  if (tile.road) {
    tile.road = false;
    return true;
  }
  return false;
}

export function canUnlockZone(state: GameState, zoneId: ZoneId): boolean {
  if (state.unlockedZones[zoneId]) return false;
  const z = ZONES[zoneId];
  if (state.coins < z.costCoins || state.stars < z.costStars) return false;
  return Object.entries(z.costItems).every(
    ([item, amt]) => state.warehouse[item as ItemType] >= (amt || 0)
  );
}

export function unlockZone(state: GameState, zoneId: ZoneId): boolean {
  if (!canUnlockZone(state, zoneId)) return false;
  const z = ZONES[zoneId];
  state.coins -= z.costCoins;
  for (const [item, amt] of Object.entries(z.costItems)) {
    state.warehouse[item as ItemType] -= amt || 0;
  }
  state.unlockedZones[zoneId] = true;

  // Natural gift building + celebratory villager
  if (zoneId === 'east') {
    state.tiles[5][9].building = makeBuilding('wheat_field', 9, 5);
    state.tiles[5][8].road = true;
  } else if (zoneId === 'west') {
    state.tiles[5][1].building = makeBuilding('lumber_camp', 1, 5);
    state.tiles[5][2].road = true;
  } else if (zoneId === 'south') {
    state.tiles[9][5].building = makeBuilding('berry_orchard', 5, 9);
    state.tiles[8][5].road = true;
  } else if (zoneId === 'north') {
    state.tiles[1][5].building = makeBuilding('clock_tower', 5, 1);
    state.tiles[2][5].road = true;
  }

  state.maxVillagers += 1;
  state.villagers.push(makeVillager(z.signPos.x, z.signPos.z, state.villagers.length, 'porter'));
  return true;
}

export function getOuterRingCost(expandLevel: number) {
  return {
    coins: 420 + expandLevel * 220,
    stars: 90 + expandLevel * 45,
  };
}

export function canExpandOuterRing(state: GameState): boolean {
  const allBaseUnlocked = (
    ['east', 'west', 'south', 'north', 'nw', 'ne', 'sw', 'se'] as ZoneId[]
  ).every((z) => state.unlockedZones[z]);
  if (!allBaseUnlocked) return false;
  const cost = getOuterRingCost(state.expandLevel);
  return state.coins >= cost.coins && state.stars >= cost.stars;
}

export function expandOuterRing(state: GameState): boolean {
  if (!canExpandOuterRing(state)) return false;
  const cost = getOuterRingCost(state.expandLevel);
  state.coins -= cost.coins;
  state.expandLevel += 1;

  const oldSize = state.gridSize;
  const newSize = oldSize + 2;
  const newTiles: TileData[][] = [];

  for (let z = 0; z < newSize; z++) {
    const row: TileData[] = [];
    for (let x = 0; x < newSize; x++) {
      if (x >= 1 && x <= oldSize && z >= 1 && z <= oldSize) {
        const old = state.tiles[z - 1][x - 1];
        old.x = x;
        old.z = z;
        if (old.building) {
          old.building.x = x;
          old.building.z = z;
        }
        row.push(old);
      } else {
        row.push({
          x,
          z,
          zone: 'center',
          road: false,
          building: null,
        });
      }
    }
    newTiles.push(row);
  }

  state.gridSize = newSize;
  state.tiles = newTiles;

  for (const v of state.villagers) {
    v.x += 1;
    v.z += 1;
    v.targetX += 1;
    v.targetZ += 1;
    v.path = v.path.map((p) => ({ x: p.x + 1, z: p.z + 1 }));
  }

  state.maxVillagers += 1;
  state.villagers.push(
    makeVillager(Math.floor(newSize / 2), 0, state.villagers.length, 'porter')
  );
  return true;
}

export function canDeliverOrder(state: GameState, order: BalloonOrder): boolean {
  return Object.entries(order.reqs).every(
    ([item, amt]) => state.warehouse[item as ItemType] >= (amt || 0)
  );
}

export function deliverOrder(state: GameState, orderId: string): BalloonOrder | null {
  const idx = state.orders.findIndex((o) => o.id === orderId);
  if (idx === -1) return null;
  const order = state.orders[idx];
  if (!canDeliverOrder(state, order)) return null;

  for (const [item, amt] of Object.entries(order.reqs)) {
    state.warehouse[item as ItemType] -= amt || 0;
  }
  state.coins += order.rewardCoins;
  state.stars += order.rewardStars;
  state.townLevel = 1 + Math.floor(state.stars / 25);

  state.orders[idx] = generateOrder(state, order.isExpress);
  return order;
}

export function refreshOrder(state: GameState, orderId: string) {
  const idx = state.orders.findIndex((o) => o.id === orderId);
  if (idx === -1) return;
  state.orders[idx] = generateOrder(state, state.orders[idx].isExpress);
}

function getAllBuildings(state: GameState): Building[] {
  const list: Building[] = [];
  for (let z = 0; z < state.gridSize; z++) {
    for (let x = 0; x < state.gridSize; x++) {
      const b = state.tiles[z][x].building;
      if (b) list.push(b);
    }
  }
  return list;
}

function findBuildingById(state: GameState, id: string | null): Building | null {
  if (!id) return null;
  for (let z = 0; z < state.gridSize; z++) {
    for (let x = 0; x < state.gridSize; x++) {
      const b = state.tiles[z][x].building;
      if (b?.id === id) return b;
    }
  }
  return null;
}

function findPath(
  state: GameState,
  sx: number,
  sz: number,
  tx: number,
  tz: number
): { x: number; z: number }[] {
  const startX = Math.round(sx);
  const startZ = Math.round(sz);
  if (startX === tx && startZ === tz) return [];

  const key = (x: number, z: number) => `${x},${z}`;
  const dist = new Map<string, number>();
  const prev = new Map<string, { x: number; z: number }>();
  const queue: { x: number; z: number; cost: number }[] = [{ x: startX, z: startZ, cost: 0 }];
  dist.set(key(startX, startZ), 0);

  const dirs = [
    [0, 1],
    [1, 0],
    [0, -1],
    [-1, 0],
  ];

  while (queue.length > 0) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift()!;
    if (cur.x === tx && cur.z === tz) break;

    for (const [dx, dz] of dirs) {
      const nx = cur.x + dx;
      const nz = cur.z + dz;
      if (!isTileUnlocked(state, nx, nz)) continue;

      const tile = state.tiles[nz][nx];
      const stepCost = tile.road ? 1.0 : 2.5;
      const nextCost = cur.cost + stepCost;
      const k = key(nx, nz);
      if (nextCost < (dist.get(k) ?? Infinity)) {
        dist.set(k, nextCost);
        prev.set(k, { x: cur.x, z: cur.z });
        queue.push({ x: nx, z: nz, cost: nextCost });
      }
    }
  }

  const path: { x: number; z: number }[] = [];
  let cur: { x: number; z: number } | undefined = { x: tx, z: tz };
  if (!prev.has(key(tx, tz))) return [{ x: tx, z: tz }];

  while (cur && !(cur.x === startX && cur.z === startZ)) {
    path.unshift(cur);
    cur = prev.get(key(cur.x, cur.z));
  }
  return path;
}

function assignVillagerTask(state: GameState, v: Villager, buildings: Building[]) {
  const warehouse = buildings.find((b) => b.type === 'warehouse');

  // 1. Rest if tired
  if (v.stamina <= 0) {
    const restSpot = buildings.find((b) => b.type === 'cottage') || warehouse;
    if (restSpot) {
      v.state = 'to_rest';
      v.destBuildingId = restSpot.id;
      v.path = findPath(state, v.x, v.z, restSpot.x, restSpot.z);
      return;
    }
  }

  // 2. Workshop that has inputs ready to craft (and no worker currently crafting it)
  for (const b of buildings) {
    if (b.type === 'mill' || b.type === 'bakery' || b.type === 'carpenter' || b.type === 'jam_house') {
      const recipes = BUILDING_RECIPES[b.type];
      if (!recipes) continue;
      const rec = recipes[b.recipeIndex % recipes.length];
      const hasInputs = Object.entries(rec.inputs).every(
        ([item, amt]) => (b.inputs[item as ItemType] || 0) >= (amt || 0)
      );
      const outSum = Object.values(b.outputs).reduce((a, c) => a + (c || 0), 0);
      if (hasInputs && outSum < 3 && !b.assignedWorkerId) {
        b.assignedWorkerId = v.id;
        v.state = 'to_craft';
        v.jobBuildingId = b.id;
        v.path = findPath(state, v.x, v.z, b.x, b.z);
        return;
      }
    }
  }

  // 3. Deliver output from any producer/workshop to a needing workshop OR warehouse
  // Count how many villagers are already en route to pick up from each building
  const pendingPickups = new Map<string, number>();
  for (const other of state.villagers) {
    if (other.state === 'to_gather' && other.sourceBuildingId) {
      pendingPickups.set(
        other.sourceBuildingId,
        (pendingPickups.get(other.sourceBuildingId) || 0) + 1
      );
    }
  }

  // Collect all valid pickup tasks and pick the closest unclaimed one!
  const pickupCandidates: {
    src: Building;
    dest: Building;
    item: ItemType;
    dist: number;
  }[] = [];

  for (const src of buildings) {
    const outEntries = Object.entries(src.outputs).filter(([, qty]) => (qty || 0) > 0);
    if (outEntries.length === 0) continue;
    const totalOut = outEntries.reduce((sum, [, qty]) => sum + (qty || 0), 0);
    const claimed = pendingPickups.get(src.id) || 0;
    if (totalOut <= claimed) continue;

    const [itemStr] = outEntries[0];
    const item = itemStr as ItemType;

    const needy = buildings.find((dst) => {
      const recipes = BUILDING_RECIPES[dst.type];
      if (!recipes) return false;
      const rec = recipes[dst.recipeIndex % recipes.length];
      return Boolean(rec.inputs[item]) && (dst.inputs[item] || 0) < 3;
    });

    const dest = needy || warehouse;
    if (dest && dest.id !== src.id) {
      const dist = Math.abs(src.x - v.x) + Math.abs(src.z - v.z);
      pickupCandidates.push({ src, dest, item, dist });
    }
  }

  if (pickupCandidates.length > 0) {
    // Prefer closest unclaimed output (with slight tie-break on fuller stacks)
    pickupCandidates.sort((a, b) => a.dist - b.dist);
    const chosen = pickupCandidates[0];
    v.state = 'to_gather';
    v.sourceBuildingId = chosen.src.id;
    v.destBuildingId = chosen.dest.id;
    v.carrying = chosen.item;
    v.path = findPath(state, v.x, v.z, chosen.src.x, chosen.src.z);
    return;
  }

  // 4. Fetch ingredient from warehouse for a needy workshop
  if (warehouse) {
    for (const dst of buildings) {
      const recipes = BUILDING_RECIPES[dst.type];
      if (!recipes || dst.type === 'wheat_field' || dst.type === 'lumber_camp' || dst.type === 'berry_orchard') {
        continue;
      }
      const rec = recipes[dst.recipeIndex % recipes.length];
      for (const [itemStr, needAmt] of Object.entries(rec.inputs)) {
        const item = itemStr as ItemType;
        if ((dst.inputs[item] || 0) < (needAmt || 1) && state.warehouse[item] > 0) {
          v.state = 'to_gather';
          v.sourceBuildingId = warehouse.id;
          v.destBuildingId = dst.id;
          v.carrying = item;
          v.path = findPath(state, v.x, v.z, warehouse.x, warehouse.z);
          return;
        }
      }
    }
  }

  // 5. Gentle idle stroll around unlocked tiles
  if (Math.random() < 0.04) {
    const unlocked: TileData[] = [];
    for (let z = 0; z < state.gridSize; z++) {
      for (let x = 0; x < state.gridSize; x++) {
        if (isTileUnlocked(state, x, z)) unlocked.push(state.tiles[z][x]);
      }
    }
    const pick = unlocked[Math.floor(Math.random() * unlocked.length)];
    if (pick) {
      v.path = findPath(state, v.x, v.z, pick.x, pick.z);
    }
  }
}

export function stepSimulation(state: GameState, dt: number): { bursts: BurstEvent[]; crafted: number } {
  const bursts: BurstEvent[] = [];
  let crafted = 0;
  const now = performance.now();
  const buildings = getAllBuildings(state);

  const hasClockTower = buildings.some((b) => b.type === 'clock_tower');
  const flowerbeds = buildings.filter((b) => b.type === 'flowerbed');

  // 1. Step natural resource producers (wheat_field, lumber_camp, berry_orchard)
  for (const b of buildings) {
    const isProducer =
      b.type === 'wheat_field' || b.type === 'lumber_camp' || b.type === 'berry_orchard';
    if (isProducer) {
      const rec = BUILDING_RECIPES[b.type]![0];
      const outQty = b.outputs[rec.output] || 0;
      if (outQty < 3) {
        const nearFlower = flowerbeds.some((f) => Math.abs(f.x - b.x) <= 1 && Math.abs(f.z - b.z) <= 1);
        const speedMult = (hasClockTower ? 1.25 : 1.0) * (nearFlower ? 1.15 : 1.0);
        b.progress += (dt / rec.time) * speedMult;
        b.statusHint = 'working';
        if (b.progress >= 1) {
          b.progress = 0;
          b.outputs[rec.output] = outQty + 1;
          crafted += 1;
          bursts.push({ id: genId('bst'), x: b.x, z: b.z, color: ITEM_META[rec.output].color });
        }
      } else {
        b.statusHint = 'ready';
      }
    } else if (b.type === 'mill' || b.type === 'bakery' || b.type === 'carpenter' || b.type === 'jam_house') {
      const recipes = BUILDING_RECIPES[b.type]!;
      const rec = recipes[b.recipeIndex % recipes.length];
      const hasInputs = Object.entries(rec.inputs).every(
        ([item, amt]) => (b.inputs[item as ItemType] || 0) >= (amt || 0)
      );
      if (b.assignedWorkerId && hasInputs) b.statusHint = 'working';
      else if (!hasInputs) b.statusHint = 'need_input';
      else b.statusHint = 'ready';
    }
  }

  // 2. Step Villagers
  for (const v of state.villagers) {
    const isTurbo = v.turboUntil > now;
    const tileUnder = state.tiles[Math.round(v.z)]?.[Math.round(v.x)];
    const onRoad = Boolean(tileUnder?.road);
    const moveSpeed = (onRoad ? 2.45 : 1.5) * (isTurbo ? 1.9 : 1.0);

    // Move along path if any
    if (v.path.length > 0) {
      const next = v.path[0];
      const dx = next.x - v.x;
      const dz = next.z - v.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.08) {
        v.x = next.x;
        v.z = next.z;
        v.path.shift();
      } else {
        const step = Math.min(dist, moveSpeed * dt);
        v.x += (dx / dist) * step;
        v.z += (dz / dist) * step;
      }
      continue;
    }

    // Arrived at path destination!
    if (v.state === 'idle') {
      assignVillagerTask(state, v, buildings);
    } else if (v.state === 'to_rest') {
      v.state = 'resting';
      v.actionTimer = 2.6;
    } else if (v.state === 'resting') {
      v.actionTimer -= dt * (isTurbo ? 2 : 1);
      if (v.actionTimer <= 0) {
        v.stamina = 4;
        v.state = 'idle';
        bursts.push({ id: genId('bst'), x: v.x, z: v.z, color: '#fde047' });
      }
    } else if (v.state === 'to_gather') {
      const src = findBuildingById(state, v.sourceBuildingId);
      const dst = findBuildingById(state, v.destBuildingId);
      const wanted = v.carrying;
      v.carrying = null;

      if (src && dst && wanted) {
        let picked = false;
        if (src.type === 'warehouse') {
          if (state.warehouse[wanted] > 0) {
            state.warehouse[wanted] -= 1;
            picked = true;
          }
        } else if ((src.outputs[wanted] || 0) > 0) {
          src.outputs[wanted] = (src.outputs[wanted] || 1) - 1;
          picked = true;
        }

        if (picked) {
          v.carrying = wanted;
          v.state = 'to_deliver';
          v.path = findPath(state, v.x, v.z, dst.x, dst.z);
        } else {
          v.state = 'idle';
        }
      } else {
        v.state = 'idle';
      }
    } else if (v.state === 'to_deliver') {
      const dst = findBuildingById(state, v.destBuildingId);
      if (dst && v.carrying) {
        if (dst.type === 'warehouse') {
          state.warehouse[v.carrying] += 1;
        } else {
          dst.inputs[v.carrying] = (dst.inputs[v.carrying] || 0) + 1;
        }
        v.stamina = Math.max(0, v.stamina - 1);
      }
      v.carrying = null;
      v.state = 'idle';
    } else if (v.state === 'to_craft') {
      const b = findBuildingById(state, v.jobBuildingId);
      if (b) {
        v.state = 'crafting';
        b.progress = 0;
      } else {
        v.state = 'idle';
      }
    } else if (v.state === 'crafting') {
      const b = findBuildingById(state, v.jobBuildingId);
      const recipes = b ? BUILDING_RECIPES[b.type] : undefined;
      if (!b || !recipes) {
        v.jobBuildingId = null;
        v.state = 'idle';
        continue;
      }
      const rec = recipes[b.recipeIndex % recipes.length];
      const hasInputs = Object.entries(rec.inputs).every(
        ([item, amt]) => (b.inputs[item as ItemType] || 0) >= (amt || 0)
      );
      if (!hasInputs) {
        b.assignedWorkerId = null;
        v.jobBuildingId = null;
        v.state = 'idle';
        continue;
      }

      const nearFlower = flowerbeds.some((f) => Math.abs(f.x - b.x) <= 1 && Math.abs(f.z - b.z) <= 1);
      const mult = (isTurbo ? 1.9 : 1.0) * (hasClockTower ? 1.25 : 1.0) * (nearFlower ? 1.15 : 1.0);
      b.progress += (dt / rec.time) * mult;
      if (b.progress >= 1) {
        b.progress = 0;
        for (const [item, amt] of Object.entries(rec.inputs)) {
          b.inputs[item as ItemType] = (b.inputs[item as ItemType] || 0) - (amt || 0);
        }
        b.outputs[rec.output] = (b.outputs[rec.output] || 0) + 1;
        b.assignedWorkerId = null;
        v.jobBuildingId = null;
        v.stamina = Math.max(0, v.stamina - 1);
        v.state = 'idle';
        crafted += 1;
        bursts.push({ id: genId('bst'), x: b.x, z: b.z, color: ITEM_META[rec.output].color });
      }
    }
  }

  return { bursts, crafted };
}

export function boostVillager(v: Villager) {
  v.turboUntil = performance.now() + 10000;
}

export function tapBuildingHarvest(state: GameState, x: number, z: number): ItemType | null {
  const b = state.tiles[z]?.[x]?.building;
  if (!b) return null;
  for (const [k, qty] of Object.entries(b.outputs)) {
    if ((qty || 0) > 0) {
      b.outputs[k as ItemType] = (qty || 1) - 1;
      state.warehouse[k as ItemType] += 1;
      return k as ItemType;
    }
  }
  return null;
}
