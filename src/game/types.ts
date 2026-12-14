export type ItemType =
  | 'wheat'
  | 'flour'
  | 'croissant'
  | 'wood'
  | 'chair'
  | 'berry'
  | 'jam'
  | 'pie';

export type BuildingType =
  | 'warehouse'
  | 'cottage'
  | 'wheat_field'
  | 'mill'
  | 'bakery'
  | 'lumber_camp'
  | 'carpenter'
  | 'berry_orchard'
  | 'jam_house'
  | 'clock_tower'
  | 'flowerbed';

export type ZoneId = 'center' | 'east' | 'west' | 'south' | 'north' | 'nw' | 'ne' | 'sw' | 'se';

export type ToolType = 'select' | 'road' | BuildingType | 'eraser' | 'pan';

export type VillagerState =
  | 'idle'
  | 'to_gather'
  | 'gathering'
  | 'to_deliver'
  | 'to_craft'
  | 'crafting'
  | 'to_rest'
  | 'resting';

export type VillagerRole = 'farmer' | 'baker' | 'carpenter' | 'porter';

export interface Villager {
  id: string;
  name: string;
  x: number; // continuous grid coords
  z: number;
  targetX: number;
  targetZ: number;
  path: { x: number; z: number }[];
  state: VillagerState;
  role: VillagerRole;
  carrying: ItemType | null;
  jobBuildingId: string | null;
  sourceBuildingId: string | null;
  destBuildingId: string | null;
  actionTimer: number;
  stamina: number; // 0..4 tasks before resting
  turboUntil: number; // timestamp ms
  hatColor: string;
}

export interface Building {
  id: string;
  type: BuildingType;
  x: number;
  z: number;
  progress: number; // 0..1
  inputs: Partial<Record<ItemType, number>>;
  outputs: Partial<Record<ItemType, number>>;
  recipeIndex: number; // for multi-recipe workshops like bakery
  assignedWorkerId: string | null;
  statusHint: 'working' | 'need_input' | 'ready' | 'idle';
}

export interface TileData {
  x: number;
  z: number;
  zone: ZoneId | null; // null = decorative corner cliff/forest
  road: boolean;
  building: Building | null;
}

export interface BalloonOrder {
  id: string;
  reqs: Partial<Record<ItemType, number>>;
  rewardCoins: number;
  rewardStars: number;
  isExpress?: boolean;
}

export interface ZoneDef {
  id: ZoneId;
  name: string;
  emoji: string;
  costCoins: number;
  costStars: number;
  costItems: Partial<Record<ItemType, number>>;
  unlockDesc: string;
  signPos: { x: number; z: number };
}

export interface BurstEvent {
  id: string;
  x: number;
  z: number;
  color: string;
}

export interface GameState {
  gridSize: number;
  expandLevel: number;
  tiles: TileData[][];
  unlockedZones: Record<ZoneId, boolean>;
  villagers: Villager[];
  maxVillagers: number;
  coins: number;
  stars: number;
  townLevel: number;
  warehouse: Record<ItemType, number>;
  orders: BalloonOrder[];
  muted: boolean;
}

export const GRID_SIZE = 11;

export const ITEM_META: Record<ItemType, { name: string; emoji: string; color: string; price: number }> = {
  wheat: { name: '小麦', emoji: '🌾', color: '#facc15', price: 4 },
  flour: { name: '面粉', emoji: '🥛', color: '#fef9c3', price: 9 },
  croissant: { name: '牛角包', emoji: '🥐', color: '#f59e0b', price: 20 },
  wood: { name: '圆木', emoji: '🪵', color: '#b45309', price: 6 },
  chair: { name: '小木椅', emoji: '🪑', color: '#d97706', price: 24 },
  berry: { name: '云朵莓', emoji: '🍓', color: '#fb7185', price: 7 },
  jam: { name: '莓果酱', emoji: '🍯', color: '#f43f5e', price: 22 },
  pie: { name: '云莓派', emoji: '🥧', color: '#ec4899', price: 48 },
};

export interface RecipeDef {
  inputs: Partial<Record<ItemType, number>>;
  output: ItemType;
  time: number;
}

export const BUILDING_RECIPES: Partial<Record<BuildingType, RecipeDef[]>> = {
  wheat_field: [{ inputs: {}, output: 'wheat', time: 2.8 }],
  mill: [{ inputs: { wheat: 1 }, output: 'flour', time: 3.2 }],
  bakery: [
    { inputs: { flour: 1 }, output: 'croissant', time: 3.5 },
    { inputs: { flour: 1, jam: 1 }, output: 'pie', time: 4.5 },
  ],
  lumber_camp: [{ inputs: {}, output: 'wood', time: 3.2 }],
  carpenter: [{ inputs: { wood: 2 }, output: 'chair', time: 4.0 }],
  berry_orchard: [{ inputs: {}, output: 'berry', time: 3.2 }],
  jam_house: [{ inputs: { berry: 2 }, output: 'jam', time: 3.8 }],
};

export interface BuildingMeta {
  name: string;
  emoji: string;
  desc: string;
  costCoins: number;
  requiredZone?: ZoneId;
  removable: boolean;
}

export const BUILDING_META: Record<BuildingType, BuildingMeta> = {
  warehouse: { name: '小村仓库', emoji: '🏡', desc: '存放全村物资与成品', costCoins: 0, removable: false },
  cottage: { name: '蘑菇小屋', emoji: '🍄', desc: '居民 +2，也是休息驿站', costCoins: 35, removable: true },
  wheat_field: { name: '金麦田', emoji: '🌾', desc: '种植小麦，可点击催熟', costCoins: 20, removable: true },
  mill: { name: '风车磨坊', emoji: '🌬️', desc: '🌾×1 → 🥛面粉', costCoins: 30, removable: true },
  bakery: { name: '云朵面包房', emoji: '🥐', desc: '🥛→🥐 或 🥛+🍯→🥧', costCoins: 45, removable: true },
  lumber_camp: { name: '松果林场', emoji: '🌲', desc: '采集圆木 🪵', costCoins: 35, requiredZone: 'west', removable: true },
  carpenter: { name: '木工坊', emoji: '🪑', desc: '🪵×2 → 🪑小木椅', costCoins: 55, requiredZone: 'west', removable: true },
  berry_orchard: { name: '云莓果园', emoji: '🍓', desc: '采摘云朵莓 🍓', costCoins: 45, requiredZone: 'south', removable: true },
  jam_house: { name: '果酱屋', emoji: '🍯', desc: '🍓×2 → 🍯莓果酱', costCoins: 65, requiredZone: 'south', removable: true },
  clock_tower: { name: '星光钟楼', emoji: '🕰️', desc: '全村制作速度 +25%', costCoins: 150, requiredZone: 'north', removable: true },
  flowerbed: { name: '郁金香花坛', emoji: '🌷', desc: '让周围建筑速度 +15%', costCoins: 15, removable: true },
};

export const ZONES: Record<ZoneId, ZoneDef> = {
  center: {
    id: 'center',
    name: '中心广场',
    emoji: '🏡',
    costCoins: 0,
    costStars: 0,
    costItems: {},
    unlockDesc: '5×5 初始广场',
    signPos: { x: 5, z: 5 },
  },
  east: {
    id: 'east',
    name: '东郊麦田',
    emoji: '🌾',
    costCoins: 65,
    costStars: 12,
    costItems: {},
    unlockDesc: '解锁东侧农地 · 赠麦田',
    signPos: { x: 9, z: 5 },
  },
  west: {
    id: 'west',
    name: '西麓林场',
    emoji: '🌲',
    costCoins: 140,
    costStars: 28,
    costItems: {},
    unlockDesc: '解锁林场与木工坊',
    signPos: { x: 1, z: 5 },
  },
  south: {
    id: 'south',
    name: '南岸果园',
    emoji: '🍓',
    costCoins: 240,
    costStars: 50,
    costItems: { chair: 1 },
    unlockDesc: '解锁果园与果酱屋',
    signPos: { x: 5, z: 9 },
  },
  north: {
    id: 'north',
    name: '北坡钟楼',
    emoji: '🕰️',
    costCoins: 380,
    costStars: 80,
    costItems: { chair: 2 },
    unlockDesc: '解锁星光钟楼',
    signPos: { x: 5, z: 1 },
  },
  nw: {
    id: 'nw',
    name: '西北林角',
    emoji: '🌲',
    costCoins: 280,
    costStars: 60,
    costItems: { chair: 1 },
    unlockDesc: '居民 +1',
    signPos: { x: 1, z: 1 },
  },
  ne: {
    id: 'ne',
    name: '东北田角',
    emoji: '🌻',
    costCoins: 280,
    costStars: 60,
    costItems: { croissant: 2 },
    unlockDesc: '居民 +1',
    signPos: { x: 9, z: 1 },
  },
  sw: {
    id: 'sw',
    name: '西南果角',
    emoji: '🍓',
    costCoins: 320,
    costStars: 70,
    costItems: { jam: 1 },
    unlockDesc: '居民 +1',
    signPos: { x: 1, z: 9 },
  },
  se: {
    id: 'se',
    name: '东南花角',
    emoji: '🌷',
    costCoins: 320,
    costStars: 70,
    costItems: { pie: 1 },
    unlockDesc: '居民 +1',
    signPos: { x: 9, z: 9 },
  },
};
