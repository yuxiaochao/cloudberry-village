import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  RefreshCw,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  BUILDING_META,
  BUILDING_RECIPES,
  ITEM_META,
  ZONES,
  type BalloonOrder,
  type Building,
  type BuildingType,
  type GameState,
  type ItemType,
  type ToolType,
  type ZoneId,
} from './game/types';
import {
  boostVillager,
  canDeliverOrder,
  canExpandOuterRing,
  canUnlockZone,
  createInitialGameState,
  deliverOrder,
  expandOuterRing,
  getOuterRingCost,
  placeBuilding,
  placeRoad,
  refreshOrder,
  removeBuildingOrRoad,
  stepSimulation,
  tapBuildingHarvest,
  unlockZone,
} from './game/simulation';
import { TownDioramaScene } from './game/scene3d';
import { sound } from './game/sound';
import { BuildingIcon } from './components/BuildingIcon';
import {
  BalloonBadgeIcon,
  CoinIcon,
  ExpandBadgeIcon,
  ItemIcon,
  StarIcon,
  VillagerBadgeIcon,
  WarehouseBadgeIcon,
} from './components/GameIcons';
import './App.css';

interface BuildingOverlay {
  id: string;
  left: number;
  top: number;
  kind: 'working' | 'need' | 'ready';
  item: ItemType;
  label: string;
  progress: number;
}

interface BuildCardItem {
  id: BuildingType;
  tag: string;
  category: 'prod' | 'town';
}

const BUILD_CATALOG: BuildCardItem[] = [
  { id: 'wheat_field', tag: '产出 小麦', category: 'prod' },
  { id: 'mill', tag: '小麦 → 面粉', category: 'prod' },
  { id: 'bakery', tag: '面粉 → 面包/派', category: 'prod' },
  { id: 'lumber_camp', tag: '产出 圆木', category: 'prod' },
  { id: 'carpenter', tag: '圆木 → 木椅', category: 'prod' },
  { id: 'berry_orchard', tag: '产出 云莓', category: 'prod' },
  { id: 'jam_house', tag: '云莓 → 果酱', category: 'prod' },
  { id: 'cottage', tag: '居民 +2', category: 'town' },
  { id: 'flowerbed', tag: '周围 +15%', category: 'town' },
  { id: 'clock_tower', tag: '全村 +25%', category: 'town' },
];

export function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<TownDioramaScene | null>(null);
  const stateRef = useRef<GameState>(createInitialGameState());

  const [tool, setTool] = useState<ToolType>('select');
  const [buildDrawerOpen, setBuildDrawerOpen] = useState(false);
  const [buildTab, setBuildTab] = useState<'prod' | 'town'>('prod');
  const [muted, setMuted] = useState(false);
  const [selectedPos, setSelectedPos] = useState<{ x: number; z: number } | null>(null);
  const [selectedBuilding, setSelectedBuilding] = useState<Building | null>(null);
  const [activeSheet, setActiveSheet] = useState<'expand' | 'warehouse' | 'orders' | 'guide' | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [overlays, setOverlays] = useState<BuildingOverlay[]>([]);

  const [hud, setHud] = useState({
    coins: stateRef.current.coins,
    stars: stateRef.current.stars,
    townLevel: stateRef.current.townLevel,
    villagerCount: stateRef.current.villagers.length,
    warehouse: { ...stateRef.current.warehouse },
    orders: [...stateRef.current.orders],
    unlockedZones: { ...stateRef.current.unlockedZones },
    gridSize: stateRef.current.gridSize,
  });

  const toolRef = useRef(tool);
  const selectedPosRef = useRef(selectedPos);
  toolRef.current = tool;
  selectedPosRef.current = selectedPos;

  const toastTimerRef = useRef<number | null>(null);
  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 1800);
  }, []);

  const syncHud = useCallback(() => {
    const s = stateRef.current;
    setHud({
      coins: s.coins,
      stars: s.stars,
      townLevel: s.townLevel,
      villagerCount: s.villagers.length,
      warehouse: { ...s.warehouse },
      orders: s.orders.map((o) => ({ ...o, reqs: { ...o.reqs } })),
      unlockedZones: { ...s.unlockedZones },
      gridSize: s.gridSize,
    });

    if (sceneRef.current) {
      const nextOverlays: BuildingOverlay[] = [];
      for (let z = 0; z < s.gridSize; z++) {
        for (let x = 0; x < s.gridSize; x++) {
          const b = s.tiles[z][x].building;
          if (!b) continue;
          const recipes = BUILDING_RECIPES[b.type];
          if (!recipes) continue;
          const rec = recipes[b.recipeIndex % recipes.length];
          const pos = sceneRef.current.getBuildingScreenPos(b.x, b.z);
          if (!pos.visible) continue;

          const outEntry = Object.entries(b.outputs).find(([, q]) => (q || 0) > 0);
          if (b.statusHint === 'working') {
            const rem = Math.max(0.1, rec.time * (1 - b.progress));
            nextOverlays.push({
              id: b.id,
              left: pos.left,
              top: pos.top,
              kind: 'working',
              item: rec.output,
              label: `${rem.toFixed(1)}s`,
              progress: b.progress,
            });
          } else if (outEntry) {
            const [itemKey, qty] = outEntry;
            nextOverlays.push({
              id: b.id,
              left: pos.left,
              top: pos.top,
              kind: 'ready',
              item: itemKey as ItemType,
              label: `×${qty}`,
              progress: 1,
            });
          } else if (b.statusHint === 'need_input') {
            const missingKey = Object.keys(rec.inputs).find(
              (k) => (b.inputs[k as ItemType] || 0) < (rec.inputs[k as ItemType] || 1)
            ) as ItemType | undefined;
            if (missingKey) {
              nextOverlays.push({
                id: b.id,
                left: pos.left,
                top: pos.top,
                kind: 'need',
                item: missingKey,
                label: '缺',
                progress: 0,
              });
            }
          }
        }
      }
      setOverlays(nextOverlays);
    }

    if (selectedPosRef.current) {
      const b = s.tiles[selectedPosRef.current.z]?.[selectedPosRef.current.x]?.building || null;
      setSelectedBuilding(
        b ? { ...b, inputs: { ...b.inputs }, outputs: { ...b.outputs } } : null
      );
      if (!b) {
        setSelectedPos(null);
        sceneRef.current?.setSelectedTile(null);
      }
    }
  }, []);

  const selectTile = useCallback((x: number, z: number) => {
    const b = stateRef.current.tiles[z]?.[x]?.building || null;
    if (b) {
      setSelectedPos({ x, z });
      setSelectedBuilding({ ...b, inputs: { ...b.inputs }, outputs: { ...b.outputs } });
      sceneRef.current?.setSelectedTile({ x, z });
    } else {
      setSelectedPos(null);
      setSelectedBuilding(null);
      sceneRef.current?.setSelectedTile(null);
    }
  }, []);

  const handleVillagerTap = useCallback(
    (villagerId: string) => {
      const v = stateRef.current.villagers.find((item) => item.id === villagerId);
      if (!v) return;
      boostVillager(v);
      sound.playTapVillager();
      sceneRef.current?.spawnBurst(v.x, v.z, '#fb7185');
      showToast(`${v.name} · 干劲×2`);
    },
    [showToast]
  );

  const handleTileTap = useCallback(
    (x: number, z: number) => {
      const s = stateRef.current;
      const activeTool = toolRef.current;
      const tile = s.tiles[z]?.[x];
      if (!tile) return;

      if (tile.zone && !s.unlockedZones[tile.zone]) {
        setActiveSheet('expand');
        return;
      }

      if (activeTool === 'select') {
        const harvested = tapBuildingHarvest(s, x, z);
        if (harvested) {
          sound.playHarvest();
          sceneRef.current?.spawnBurst(x, z, ITEM_META[harvested].color);
          showToast(`+1 ${ITEM_META[harvested].name}`);
          syncHud();
        }
        selectTile(x, z);
        return;
      }

      if (activeTool === 'road') {
        if (placeRoad(s, x, z)) {
          sound.playRoad();
          sceneRef.current?.syncState(s);
        }
        return;
      }

      if (activeTool === 'eraser') {
        if (removeBuildingOrRoad(s, x, z)) {
          sound.playRemove();
          sceneRef.current?.spawnBurst(x, z, '#fb7185');
          sceneRef.current?.syncState(s);
          syncHud();
        }
        return;
      }

      if (activeTool === 'pan') return;

      const bType = activeTool as BuildingType;
      const res = placeBuilding(s, bType, x, z);
      if (res.ok) {
        sound.playPlace();
        sceneRef.current?.spawnBurst(x, z, '#fde047');
        sceneRef.current?.syncState(s);
        syncHud();
      } else if (res.reason === 'no_coins') {
        showToast('金币不足');
      } else if (res.reason === 'zone_required') {
        setActiveSheet('expand');
      } else if (res.reason === 'occupied') {
        selectTile(x, z);
      }
    },
    [selectTile, showToast, syncHud]
  );

  const handleRoadDrag = useCallback((x: number, z: number) => {
    if (placeRoad(stateRef.current, x, z)) {
      sound.playRoad();
      sceneRef.current?.syncState(stateRef.current);
    }
  }, []);

  useEffect(() => {
    if (!mountRef.current) return;
    const diorama = new TownDioramaScene(mountRef.current, {
      onTileTap: handleTileTap,
      onRoadDrag: handleRoadDrag,
      onVillagerTap: handleVillagerTap,
    });
    sceneRef.current = diorama;
    diorama.syncState(stateRef.current);

    let last = performance.now();
    let hudTimer = 0;
    let raf = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      const res = stepSimulation(stateRef.current, dt);
      for (const b of res.bursts) diorama.spawnBurst(b.x, b.z, b.color);
      diorama.syncState(stateRef.current);

      hudTimer += dt;
      if (hudTimer >= 0.1) {
        hudTimer = 0;
        syncHud();
      }

      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      diorama.dispose();
      sceneRef.current = null;
    };
  }, [handleRoadDrag, handleTileTap, handleVillagerTap, syncHud]);

  useEffect(() => {
    sceneRef.current?.setTool(tool);
  }, [tool]);

  const handleDeliverOrder = (order: BalloonOrder) => {
    const done = deliverOrder(stateRef.current, order.id);
    if (done) {
      sound.playOrderDeliver();
      sceneRef.current?.triggerBalloonHop();
      showToast(`已发货 +${done.rewardCoins} 金币`);
      syncHud();
    } else {
      showToast('库存不足');
    }
  };

  const handleUnlockZone = (zoneId: ZoneId) => {
    if (unlockZone(stateRef.current, zoneId)) {
      sound.playUnlockZone();
      const pos = ZONES[zoneId].signPos;
      sceneRef.current?.spawnBurst(pos.x, pos.z, '#4ade80');
      sceneRef.current?.syncState(stateRef.current);
      syncHud();
      setActiveSheet(null);
      showToast(`已扩建 ${ZONES[zoneId].name}`);
    }
  };

  const hasReadyOrder = hud.orders.some((o) => canDeliverOrder(stateRef.current, o));
  const hasExpandableZone =
    (['east', 'west', 'south', 'north', 'nw', 'ne', 'sw', 'se'] as ZoneId[]).some((z) =>
      canUnlockZone(stateRef.current, z)
    ) || canExpandOuterRing(stateRef.current);

  return (
    <div className="game-shell">
      <div ref={mountRef} className="canvas-layer" />

      {/* Floating World-Space Building Task & Countdown Badges */}
      <div className="overlay-layer">
        {overlays.map((ov) => (
          <div
            key={ov.id}
            className={`bld-badge ${ov.kind}`}
            style={{ left: `${ov.left}px`, top: `${ov.top}px` }}
          >
            <div className="bld-badge-row">
              {ov.kind === 'need' ? (
                <>
                  <span>缺</span>
                  <ItemIcon type={ov.item} size={13} />
                </>
              ) : (
                <>
                  <ItemIcon type={ov.item} size={13} />
                  <span>{ov.label}</span>
                </>
              )}
            </div>
            {ov.kind === 'working' && (
              <div className="bld-mini-bar">
                <div
                  className="bld-mini-fill"
                  style={{ width: `${Math.round(ov.progress * 100)}%` }}
                />
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Top HUD */}
      <div className="top-hud">
        <div className="hud-row">
          <div className="hud-group">
            <div className="level-badge">
              <StarIcon size={18} />
              <span className="level-num">Lv.{hud.townLevel}</span>
            </div>
            <div className="stat-pill">
              <VillagerBadgeIcon size={16} />
              <span>{hud.villagerCount}</span>
            </div>
            <div className="stat-pill">
              <CoinIcon size={16} />
              <span>{hud.coins}</span>
            </div>
          </div>

          <div className="hud-group">
            <button
              className="round-btn"
              onClick={() => {
                const next = !muted;
                setMuted(next);
                sound.setMuted(next);
              }}
              aria-label="声音"
            >
              {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
            </button>
            <button
              className="round-btn"
              onClick={() => {
                stateRef.current = createInitialGameState();
                setSelectedPos(null);
                setSelectedBuilding(null);
                sceneRef.current?.setSelectedTile(null);
                sceneRef.current?.syncState(stateRef.current);
                syncHud();
                showToast('已重置村庄');
              }}
              aria-label="重置"
            >
              <RotateCcw size={16} />
            </button>
          </div>
        </div>

        {/* Compact Icon-First Order Ribbon */}
        <div className="order-ribbon">
          {hud.orders.map((ord) => {
            const ready = canDeliverOrder(stateRef.current, ord);
            return (
              <div
                key={ord.id}
                className={`order-pill ${ready ? 'ready' : ''}`}
                onClick={() => handleDeliverOrder(ord)}
              >
                {Object.entries(ord.reqs).map(([k, amt]) => {
                  const have = hud.warehouse[k as ItemType];
                  const ok = have >= (amt || 0);
                  return (
                    <span key={k} className={`order-pill-item ${ok ? 'ok' : 'miss'}`}>
                      <ItemIcon type={k as ItemType} size={15} />
                      {have}/{amt}
                    </span>
                  );
                })}
                <span className="order-pill-reward">
                  <CoinIcon size={12} />
                  {ord.rewardCoins}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Right Side Action Rail */}
      <div className="side-rail">
        <button className="rail-btn" onClick={() => setActiveSheet('orders')}>
          <BalloonBadgeIcon size={21} />
          <span className="rail-label">订单</span>
          {hasReadyOrder && <span className="notify-dot" />}
        </button>
        <button className="rail-btn" onClick={() => setActiveSheet('warehouse')}>
          <WarehouseBadgeIcon size={21} />
          <span className="rail-label">仓库</span>
        </button>
        <button className="rail-btn" onClick={() => setActiveSheet('expand')}>
          <ExpandBadgeIcon size={21} />
          <span className="rail-label">扩建</span>
          {hasExpandableZone && <span className="notify-dot" />}
        </button>
        <button className="rail-btn" onClick={() => setActiveSheet('guide')}>
          <BookOpen size={19} color="#78350f" />
          <span className="rail-label">配方</span>
        </button>
      </div>

      {toast && <div className="toast-banner">{toast}</div>}

      {/* Bottom Dock */}
      <div className="bottom-dock">
        {selectedBuilding && (
          <div className="inspector-card">
            <div className="inspector-top">
              <div className="inspector-title">
                <BuildingIcon type={selectedBuilding.type} size={26} />
                <span>{BUILDING_META[selectedBuilding.type].name}</span>
                <span className="status-badge">
                  {selectedBuilding.statusHint === 'working'
                    ? '制作中'
                    : selectedBuilding.statusHint === 'ready'
                    ? '可收获'
                    : selectedBuilding.statusHint === 'need_input'
                    ? '缺原料'
                    : '正常'}
                </span>
              </div>
              <button
                className="insp-btn"
                onClick={() => {
                  setSelectedPos(null);
                  setSelectedBuilding(null);
                  sceneRef.current?.setSelectedTile(null);
                }}
              >
                <X size={13} />
              </button>
            </div>

            {(() => {
              const recipes = BUILDING_RECIPES[selectedBuilding.type];
              if (!recipes) return null;
              const rec = recipes[selectedBuilding.recipeIndex % recipes.length];
              const rem = Math.max(0, rec.time * (1 - selectedBuilding.progress));
              return (
                <div className="insp-progress-wrap">
                  <div className="insp-progress-text">
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      {Object.entries(rec.inputs).map(([k, amt]) => (
                        <span key={k} style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                          <ItemIcon type={k as ItemType} size={14} />×{amt}
                        </span>
                      ))}
                      {Object.keys(rec.inputs).length > 0 && '→'}
                      <ItemIcon type={rec.output} size={14} />
                      {ITEM_META[rec.output].name}
                    </span>
                    <span>
                      {selectedBuilding.statusHint === 'working'
                        ? `${rem.toFixed(1)}s`
                        : `${rec.time}s`}
                    </span>
                  </div>
                  <div className="insp-progress-bg">
                    <div
                      className="insp-progress-fill"
                      style={{ width: `${Math.round(selectedBuilding.progress * 100)}%` }}
                    />
                  </div>
                </div>
              );
            })()}

            <div className="inspector-body">
              <div className="inspector-items">
                {Object.entries(selectedBuilding.outputs)
                  .filter(([, v]) => (v || 0) > 0)
                  .map(([k, v]) => (
                    <span key={k} className="item-tag">
                      <ItemIcon type={k as ItemType} size={14} />×{v}
                    </span>
                  ))}
              </div>
              <div className="inspector-actions">
                {selectedBuilding.type === 'bakery' && (
                  <button
                    className="insp-btn"
                    onClick={() => {
                      const b =
                        stateRef.current.tiles[selectedBuilding.z]?.[selectedBuilding.x]?.building;
                      if (b) {
                        const len = BUILDING_RECIPES.bakery?.length || 1;
                        b.recipeIndex = (b.recipeIndex + 1) % len;
                        b.progress = 0;
                        sound.playPlace();
                        syncHud();
                      }
                    }}
                  >
                    切换配方
                  </button>
                )}
                {BUILDING_META[selectedBuilding.type].removable && (
                  <button
                    className="insp-btn danger"
                    onClick={() => {
                      removeBuildingOrRoad(
                        stateRef.current,
                        selectedBuilding.x,
                        selectedBuilding.z
                      );
                      sound.playRemove();
                      sceneRef.current?.syncState(stateRef.current);
                      syncHud();
                    }}
                  >
                    拆除
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {buildDrawerOpen && (
          <div className="build-drawer">
            <div className="drawer-header">
              <div className="drawer-tabs">
                <button
                  className={`drawer-tab ${buildTab === 'prod' ? 'active' : ''}`}
                  onClick={() => setBuildTab('prod')}
                >
                  生产工坊
                </button>
                <button
                  className={`drawer-tab ${buildTab === 'town' ? 'active' : ''}`}
                  onClick={() => setBuildTab('town')}
                >
                  住房装饰
                </button>
              </div>
              <button className="insp-btn" onClick={() => setBuildDrawerOpen(false)}>
                <X size={14} />
              </button>
            </div>

            <div className="build-grid">
              {BUILD_CATALOG.filter((item) => item.category === buildTab).map((item) => {
                const meta = BUILDING_META[item.id];
                const locked = meta.requiredZone && !hud.unlockedZones[meta.requiredZone];
                return (
                  <button
                    key={item.id}
                    className={`build-card ${tool === item.id ? 'active' : ''} ${locked ? 'locked' : ''}`}
                    onClick={() => {
                      if (locked) {
                        setBuildDrawerOpen(false);
                        setActiveSheet('expand');
                        return;
                      }
                      setTool(item.id);
                      setBuildDrawerOpen(false);
                    }}
                  >
                    <BuildingIcon type={item.id} size={42} />
                    <span className="build-card-name">{meta.name}</span>
                    <span className="build-card-tag">
                      {locked ? `需${ZONES[meta.requiredZone!].name}` : item.tag}
                    </span>
                    <span className="coin-badge">
                      {locked ? (
                        '未解锁'
                      ) : (
                        <>
                          <CoinIcon size={12} /> {meta.costCoins}
                        </>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="zoom-row">
          <button className="zoom-btn" onClick={() => sceneRef.current?.adjustZoom(0.12)}>
            <ZoomIn size={16} />
          </button>
          <button className="zoom-btn" onClick={() => sceneRef.current?.adjustZoom(-0.12)}>
            <ZoomOut size={16} />
          </button>
        </div>

        <div className="action-bar">
          <button
            className={`action-btn ${tool === 'select' && !buildDrawerOpen ? 'active' : ''}`}
            onClick={() => {
              setTool('select');
              setBuildDrawerOpen(false);
            }}
          >
            <BuildingIcon type="select" size={30} />
            <span className="action-label">互动</span>
          </button>
          <button
            className={`action-btn ${
              buildDrawerOpen ||
              (tool !== 'select' && tool !== 'road' && tool !== 'eraser' && tool !== 'pan')
                ? 'active'
                : ''
            }`}
            onClick={() => setBuildDrawerOpen((o) => !o)}
          >
            <BuildingIcon type="build" size={30} />
            <span className="action-label">建造</span>
          </button>
          <button
            className={`action-btn ${tool === 'road' ? 'active' : ''}`}
            onClick={() => {
              setTool('road');
              setBuildDrawerOpen(false);
            }}
          >
            <BuildingIcon type="road" size={30} />
            <span className="action-label">铺路</span>
          </button>
          <button
            className={`action-btn ${tool === 'eraser' ? 'active' : ''}`}
            onClick={() => {
              setTool('eraser');
              setBuildDrawerOpen(false);
            }}
          >
            <BuildingIcon type="eraser" size={30} />
            <span className="action-label">拆除</span>
          </button>
        </div>
      </div>

      {/* Expand Modal */}
      {activeSheet === 'expand' && (
        <div className="modal-backdrop" onClick={() => setActiveSheet(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2 className="modal-title">
                土地扩建 · {hud.gridSize}×{hud.gridSize}
              </h2>
              <button className="insp-btn" onClick={() => setActiveSheet(null)}>
                <X size={14} />
              </button>
            </div>
            {(['east', 'west', 'south', 'north', 'nw', 'ne', 'sw', 'se'] as ZoneId[]).map((zid) => {
              const z = ZONES[zid];
              const unlocked = hud.unlockedZones[zid];
              const ready = canUnlockZone(stateRef.current, zid);
              return (
                <div key={zid} className={`zone-card ${unlocked ? 'done' : ''}`}>
                  <div className="zone-info">
                    <b>{z.name}</b> · {z.unlockDesc}
                    {!unlocked && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 3 }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                          <CoinIcon size={12} /> {z.costCoins}
                        </span>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                          <StarIcon size={12} /> {z.costStars}
                        </span>
                        {Object.entries(z.costItems).map(([k, amt]) => (
                          <span key={k} style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                            <ItemIcon type={k as ItemType} size={13} />×{amt}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <button
                    className="zone-btn"
                    disabled={unlocked || !ready}
                    onClick={() => handleUnlockZone(zid)}
                  >
                    {unlocked ? '已解锁' : ready ? '解锁' : '未满足'}
                  </button>
                </div>
              );
            })}
            {(['east', 'west', 'south', 'north', 'nw', 'ne', 'sw', 'se'] as ZoneId[]).every(
              (zid) => hud.unlockedZones[zid]
            ) && (
              <div className="zone-card">
                <div className="zone-info">
                  <b>
                    外环扩建 ({hud.gridSize}×{hud.gridSize} → {hud.gridSize + 2}×{hud.gridSize + 2})
                  </b>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 3 }}>
                    <CoinIcon size={12} /> {getOuterRingCost(stateRef.current.expandLevel).coins}
                    <StarIcon size={12} /> {getOuterRingCost(stateRef.current.expandLevel).stars}
                  </div>
                </div>
                <button
                  className="zone-btn"
                  disabled={!canExpandOuterRing(stateRef.current)}
                  onClick={() => {
                    if (expandOuterRing(stateRef.current)) {
                      sound.playUnlockZone();
                      sceneRef.current?.syncState(stateRef.current);
                      syncHud();
                      setActiveSheet(null);
                      showToast(`已扩建 ${stateRef.current.gridSize}×${stateRef.current.gridSize}`);
                    }
                  }}
                >
                  扩建
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Warehouse Modal */}
      {activeSheet === 'warehouse' && (
        <div className="modal-backdrop" onClick={() => setActiveSheet(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2 className="modal-title">仓库库存</h2>
              <button className="insp-btn" onClick={() => setActiveSheet(null)}>
                <X size={14} />
              </button>
            </div>
            <div className="stock-grid">
              {(Object.keys(ITEM_META) as ItemType[]).map((k) => (
                <div key={k} className="stock-slot">
                  <span className="stock-left">
                    <ItemIcon type={k} size={20} />
                    <span>{ITEM_META[k].name}</span>
                  </span>
                  <span>{hud.warehouse[k]}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Orders Board Modal */}
      {activeSheet === 'orders' && (
        <div className="modal-backdrop" onClick={() => setActiveSheet(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2 className="modal-title">热气球订单</h2>
              <button className="insp-btn" onClick={() => setActiveSheet(null)}>
                <X size={14} />
              </button>
            </div>
            {hud.orders.map((ord) => {
              const ready = canDeliverOrder(stateRef.current, ord);
              return (
                <div key={ord.id} className={`zone-card ${ready ? 'done' : ''}`}>
                  <div className="zone-info">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      {Object.entries(ord.reqs).map(([k, amt]) => (
                        <span key={k} style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                          <ItemIcon type={k as ItemType} size={16} />
                          <b>
                            {hud.warehouse[k as ItemType]}/{amt}
                          </b>
                        </span>
                      ))}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4 }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                        <CoinIcon size={13} /> +{ord.rewardCoins}
                      </span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                        <StarIcon size={13} /> +{ord.rewardStars}
                      </span>
                      <button
                        className="insp-btn"
                        style={{ padding: '2px 6px' }}
                        onClick={() => {
                          refreshOrder(stateRef.current, ord.id);
                          syncHud();
                        }}
                      >
                        <RefreshCw size={11} /> 换单
                      </button>
                    </div>
                  </div>
                  <button
                    className="zone-btn"
                    disabled={!ready}
                    onClick={() => handleDeliverOrder(ord)}
                  >
                    发货
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Visual Recipe Guide Modal */}
      {activeSheet === 'guide' && (
        <div className="modal-backdrop" onClick={() => setActiveSheet(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2 className="modal-title">制作配方</h2>
              <button className="insp-btn" onClick={() => setActiveSheet(null)}>
                <X size={14} />
              </button>
            </div>
            <div className="chain-row">
              <ItemIcon type="wheat" size={18} /> 小麦 → <ItemIcon type="flour" size={18} /> 面粉 →{' '}
              <ItemIcon type="croissant" size={18} /> 牛角包
            </div>
            <div className="chain-row">
              <ItemIcon type="wood" size={18} /> 圆木×2 → <ItemIcon type="chair" size={18} /> 小木椅
            </div>
            <div className="chain-row">
              <ItemIcon type="berry" size={18} /> 云莓×2 → <ItemIcon type="jam" size={18} /> 果酱
            </div>
            <div className="chain-row">
              <ItemIcon type="flour" size={18} /> + <ItemIcon type="jam" size={18} /> →{' '}
              <ItemIcon type="pie" size={18} /> 云莓派
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
