import { useState, useCallback, useRef, useEffect, useMemo } from "react";

// ═══════════════════════════════════════════════════════════════════════════
//  TYPES (documented as JSDoc for clarity)
//  City: { id, x, y }
//  Individual: { route: number[], distance: number, fitness: number }
// ═══════════════════════════════════════════════════════════════════════════

// ─── GA CORE FUNCTIONS (pure — no side effects) ───────────────────────────

/** Euclidean distance between two cities (pixels). */
const euclidean = (a, b) =>
  Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);

/** Total round-trip distance of a route. O(n). */
const routeLength = (route, cities) => {
  let d = 0;
  for (let i = 0; i < route.length; i++)
    d += euclidean(cities[route[i]], cities[route[(i + 1) % route.length]]);
  return d;
};

/** Create a random Individual from a city list. */
const createIndividual = (cities) => {
  const route = Array.from({ length: cities.length }, (_, i) => i)
    .sort(() => Math.random() - 0.5);
  const distance = routeLength(route, cities);
  return { route, distance, fitness: 1 / distance };
};

/**
 * Tournament Selection — pick the best of k random candidates.
 * Balances exploration vs exploitation.
 */
const tournamentSelect = (population, k = 5) => {
  let best = population[Math.floor(Math.random() * population.length)];
  for (let i = 1; i < k; i++) {
    const c = population[Math.floor(Math.random() * population.length)];
    if (c.fitness > best.fitness) best = c;
  }
  return best;
};

/**
 * Ordered Crossover (OX) — preserves relative ordering of cities.
 * Uses a Set for O(n) child construction instead of O(n²) includes().
 */
const orderedCrossover = (routeA, routeB) => {
  const n = routeA.length;
  let s = Math.floor(Math.random() * n);
  let e = Math.floor(Math.random() * n);
  if (s > e) [s, e] = [e, s];
  const child = new Array(n).fill(-1);
  const used = new Set();
  for (let i = s; i <= e; i++) { child[i] = routeA[i]; used.add(routeA[i]); }
  let j = 0;
  for (const gene of routeB) {
    if (!used.has(gene)) {
      while (child[j] !== -1) j++;
      child[j] = gene;
      used.add(gene);
    }
  }
  return child;
};

/**
 * Swap Mutation — each gene has `rate` chance of swapping with a random gene.
 * Simple and effective for TSP.
 */
const swapMutation = (route, rate) => {
  const r = [...route];
  for (let i = 0; i < r.length; i++) {
    if (Math.random() < rate) {
      const j = Math.floor(Math.random() * r.length);
      [r[i], r[j]] = [r[j], r[i]];
    }
  }
  return r;
};

/**
 * Evolve one generation:
 * 1. Sort by fitness (desc)
 * 2. Elitism: carry top `eliteCount` individuals unchanged
 * 3. Fill rest via tournament selection + OX crossover + swap mutation
 *
 * Performance note: runs in O(popSize × n) — batched 5× per 16ms tick
 * via setTimeout to avoid blocking the main thread.
 */
const evolveGeneration = (population, cities, mutationRate, eliteCount = 2) => {
  const sorted = [...population].sort((a, b) => b.fitness - a.fitness);
  const nextGen = sorted.slice(0, eliteCount);
  while (nextGen.length < population.length) {
    const pA = tournamentSelect(sorted);
    const pB = tournamentSelect(sorted);
    const childRoute = swapMutation(orderedCrossover(pA.route, pB.route), mutationRate);
    const d = routeLength(childRoute, cities);
    nextGen.push({ route: childRoute, distance: d, fitness: 1 / d });
  }
  return nextGen;
};

// ─── POINT-TO-POINT: KNN GRAPH + DIJKSTRA ─────────────────────────────────

/**
 * Build K-Nearest Neighbors adjacency list.
 * In a complete graph with Euclidean distances, direct paths always win
 * (triangle inequality). A KNN graph forces multi-hop routes, making
 * the pathfinding problem non-trivial and interesting.
 */
const buildKNNGraph = (cities, k) => {
  const n = cities.length;
  return Array.from({ length: n }, (_, i) => {
    const neighbors = [];
    for (let j = 0; j < n; j++) {
      if (i !== j) neighbors.push({ to: j, dist: euclidean(cities[i], cities[j]) });
    }
    neighbors.sort((a, b) => a.dist - b.dist);
    return neighbors.slice(0, Math.min(k, neighbors.length));
  });
};

/**
 * Dijkstra's shortest path on a KNN graph.
 * Returns { path: number[], distance: number }.
 * If no path exists (disconnected graph), returns { path: [], distance: Infinity }.
 */
const dijkstraKNN = (cities, src, dst, k = 5) => {
  if (src === dst) return { path: [src], distance: 0 };
  const adj = buildKNNGraph(cities, k);
  const n = cities.length;
  const dist = new Array(n).fill(Infinity);
  const prev = new Array(n).fill(-1);
  const unvisited = new Set(Array.from({ length: n }, (_, i) => i));
  dist[src] = 0;

  while (unvisited.size > 0) {
    let u = -1;
    for (const v of unvisited)
      if (u === -1 || dist[v] < dist[u]) u = v;
    if (u === -1 || dist[u] === Infinity) break;
    if (u === dst) break;
    unvisited.delete(u);
    for (const { to, dist: d } of adj[u]) {
      const nd = dist[u] + d;
      if (nd < dist[to]) { dist[to] = nd; prev[to] = u; }
    }
  }

  if (dist[dst] === Infinity) return { path: [], distance: Infinity };
  const path = [];
  for (let v = dst; v !== -1; v = prev[v]) path.unshift(v);
  return { path, distance: dist[dst] };
};

// ═══════════════════════════════════════════════════════════════════════════
//  MAIN COMPONENT
// ═══════════════════════════════════════════════════════════════════════════
export default function TSPSolver() {
  const VW = 680, VH = 460;

  // Map & GA state
  const [cities, setCities] = useState([]);
  const [bestRoute, setBestRoute] = useState([]);
  const [currRoute, setCurrRoute] = useState([]);
  const [bestDist, setBestDist] = useState(0);
  const [generation, setGeneration] = useState(0);
  const [isRunning, setIsRunning] = useState(false);
  const [isDone, setIsDone] = useState(false);

  // GA Config
  const [popSize, setPopSize] = useState(80);
  const [mutRate, setMutRate] = useState(0.02);
  const [maxGen, setMaxGen] = useState(400);

  // Point-to-Point state
  const [fromId, setFromId] = useState(-1);
  const [toId, setToId] = useState(-1);
  const [p2pResult, setP2pResult] = useState(null);
  const [showP2p, setShowP2p] = useState(false);

  // Refs (bypass stale closure in tick loop)
  const timerRef = useRef(null);
  const gaRef = useRef({ pop: [], gen: 0, bestDist: Infinity, bestRoute: [] });

  // Inject Google Fonts
  useEffect(() => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "https://fonts.googleapis.com/css2?family=Share+Tech+Mono&family=Rajdhani:wght@500;700&display=swap";
    document.head.appendChild(link);
    return () => { try { document.head.removeChild(link); } catch {} };
  }, []);

  // ── Canvas click: add city ──
  const handleCanvasClick = useCallback((e) => {
    if (isRunning) return;
    const svg = e.currentTarget;
    const rect = svg.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * VW;
    const y = ((e.clientY - rect.top) / rect.height) * VH;
    setCities(prev => [...prev, { id: prev.length, x, y }]);
  }, [isRunning]);

  // ── Stop GA ──
  const stopGA = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setIsRunning(false);
  }, []);

  // ── Reset GA (keep cities) ──
  const resetGA = useCallback(() => {
    stopGA();
    setBestRoute([]); setCurrRoute([]);
    setBestDist(0); setGeneration(0);
    setIsDone(false); setP2pResult(null); setShowP2p(false);
    gaRef.current = { pop: [], gen: 0, bestDist: Infinity, bestRoute: [] };
  }, [stopGA]);

  // ── Clear everything ──
  const clearAll = useCallback(() => {
    resetGA();
    setCities([]);
    setFromId(-1); setToId(-1);
  }, [resetGA]);

  // ── Generate random cities ──
  const generateRandom = useCallback((count) => {
    clearAll();
    const padding = 40;
    const newCities = Array.from({ length: count }, (_, i) => ({
      id: i,
      x: padding + Math.random() * (VW - padding * 2),
      y: padding + Math.random() * (VH - padding * 2),
    }));
    setCities(newCities);
  }, [clearAll]);

  // ── Start GA ──
  const startGA = useCallback(() => {
    if (cities.length < 3 || isRunning) return;
    resetGA();

    const state = gaRef.current;
    state.pop = Array.from({ length: popSize }, () => createIndividual(cities));
    state.pop.sort((a, b) => b.fitness - a.fitness);
    const best0 = state.pop[0];
    state.bestDist = best0.distance;
    state.bestRoute = [...best0.route];
    state.gen = 0;

    setIsRunning(true);
    setBestRoute([...best0.route]);
    setCurrRoute([...best0.route]);
    setBestDist(best0.distance);
    setGeneration(0);

    /**
     * Performance Strategy:
     * - Run `batchSize` generations per 16ms tick (setTimeout ≈ RAF)
     * - batchSize scales with popSize to keep each tick ~8ms
     * - Only update React state once per tick (not per generation)
     * - SVG polyline strings computed via useMemo, not on every render
     * - For 300+ pop with 50+ cities, a Web Worker would be next step
     */
    const batchSize = Math.max(1, Math.ceil(popSize / 60));

    const tick = () => {
      const s = gaRef.current;
      if (s.gen >= maxGen) {
        setIsRunning(false);
        setIsDone(true);
        return;
      }
      for (let i = 0; i < batchSize && s.gen < maxGen; i++) {
        s.pop = evolveGeneration(s.pop, cities, mutRate);
        s.gen++;
        if (s.pop[0].distance < s.bestDist) {
          s.bestDist = s.pop[0].distance;
          s.bestRoute = [...s.pop[0].route];
        }
      }
      setCurrRoute([...s.pop[0].route]);
      setBestRoute([...s.bestRoute]);
      setBestDist(s.bestDist);
      setGeneration(s.gen);
      timerRef.current = setTimeout(tick, 16);
    };

    timerRef.current = setTimeout(tick, 0);
  }, [cities, popSize, mutRate, maxGen, isRunning, resetGA]);

  // ── Find shortest path (Dijkstra on KNN graph) ──
  const findShortestPath = useCallback(() => {
    if (fromId < 0 || toId < 0 || fromId === toId || cities.length < 2) return;
    const k = Math.min(5, cities.length - 1);
    const result = dijkstraKNN(cities, fromId, toId, k);
    setP2pResult(result);
    setShowP2p(result.path.length > 0);
  }, [cities, fromId, toId]);

  useEffect(() => () => { if (timerRef.current) clearTimeout(timerRef.current); }, []);

  // ── Memoized SVG polyline strings ──
  const bestPolyline = useMemo(() => {
    if (!bestRoute.length || !cities.length) return "";
    return [...bestRoute, bestRoute[0]].map(i => `${cities[i].x},${cities[i].y}`).join(" ");
  }, [bestRoute, cities]);

  const currPolyline = useMemo(() => {
    if (!currRoute.length || !cities.length || isDone) return "";
    return [...currRoute, currRoute[0]].map(i => `${cities[i].x},${cities[i].y}`).join(" ");
  }, [currRoute, cities, isDone]);

  const p2pPolyline = useMemo(() => {
    if (!p2pResult || !showP2p || !p2pResult.path.length) return "";
    return p2pResult.path.map(i => `${cities[i].x},${cities[i].y}`).join(" ");
  }, [p2pResult, showP2p, cities]);

  // KNN edges (shown when P2P mode is active)
  const knnEdges = useMemo(() => {
    if (!showP2p || cities.length < 2) return [];
    const k = Math.min(5, cities.length - 1);
    const edges = [], seen = new Set();
    for (let i = 0; i < cities.length; i++) {
      const neighbors = [];
      for (let j = 0; j < cities.length; j++) {
        if (i !== j) neighbors.push({ j, d: euclidean(cities[i], cities[j]) });
      }
      neighbors.sort((a, b) => a.d - b.d);
      for (let m = 0; m < k; m++) {
        const key = `${Math.min(i, neighbors[m].j)}-${Math.max(i, neighbors[m].j)}`;
        if (!seen.has(key)) { seen.add(key); edges.push([i, neighbors[m].j]); }
      }
    }
    return edges;
  }, [showP2p, cities]);

  const progress = maxGen > 0 ? (generation / maxGen) * 100 : 0;

  // ── Design tokens ──
  const C = {
    bg: "#06091a",
    panel: "#0b1024",
    panelBorder: "#182040",
    accent: "#00e5ff",
    green: "#39ff88",
    orange: "#ff7b3a",
    gold: "#ffc845",
    pink: "#ff4da6",
    red: "#ff3355",
    text: "#c5d8f0",
    muted: "#3a5070",
    mutedLight: "#6a8090",
  };

  const mono = "'Share Tech Mono', 'Courier New', monospace";
  const raj = "'Rajdhani', sans-serif";

  const statusLabel = isRunning ? "● EVOLVING" : isDone ? "✓ CONVERGED" : "○ STANDBY";
  const statusColor = isRunning ? C.green : isDone ? C.accent : C.muted;

  // SVG grid (stable — memoized)
  const svgGrid = useMemo(() => {
    const out = [];
    for (let x = 0; x <= VW; x += 40)
      out.push(<line key={`v${x}`} x1={x} y1={0} x2={x} y2={VH} stroke="#182040" strokeWidth={0.5} />);
    for (let y = 0; y <= VH; y += 40)
      out.push(<line key={`h${y}`} x1={0} y1={y} x2={VW} y2={y} stroke="#182040" strokeWidth={0.5} />);
    return out;
  }, []);

  // ─── Sub-components (inline for single-file) ──────────────────────────

  const SLabel = ({ children, accent }) => (
    <div style={{
      fontSize: 9, letterSpacing: 3, fontFamily: raj, fontWeight: 700,
      color: accent || C.muted, borderBottom: `1px solid ${C.panelBorder}`,
      paddingBottom: 5, marginBottom: 10,
    }}>{children}</div>
  );

  const StatBox = ({ label, value, color }) => (
    <div style={{ background: C.bg, border: `1px solid ${C.panelBorder}`, borderRadius: 3, padding: "8px 10px" }}>
      <div style={{ fontSize: 8, color: C.muted, letterSpacing: 2, marginBottom: 3 }}>{label}</div>
      <div style={{ fontSize: 20, color: color || C.text, fontWeight: "bold", lineHeight: 1, fontFamily: mono }}>{value}</div>
    </div>
  );

  const ActionBtn = ({ onClick, disabled, primary, danger, children }) => (
    <button
      onClick={onClick}
      disabled={disabled}
      style={{
        width: "100%", padding: "9px 8px",
        background: primary ? C.green : danger ? "rgba(255,51,85,0.08)" : "transparent",
        color: primary ? "#000" : danger ? C.red : C.mutedLight,
        border: `1px solid ${primary ? C.green : danger ? "rgba(255,51,85,0.35)" : C.panelBorder}`,
        borderRadius: 3, fontFamily: mono, fontSize: 10, letterSpacing: 1,
        cursor: disabled ? "not-allowed" : "pointer",
        opacity: disabled ? 0.35 : 1, transition: "opacity 0.15s",
        fontWeight: primary ? "bold" : "normal",
      }}
    >{children}</button>
  );

  const Slider = ({ label, value, min, max, step, onChange, disabled, unit }) => (
    <div style={{ marginBottom: 14 }}>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 9, color: C.muted, marginBottom: 4 }}>
        <span style={{ letterSpacing: 1 }}>{label}</span>
        <span style={{ color: C.accent }}>{value}{unit || ""}</span>
      </div>
      <input type="range" min={min} max={max} step={step} value={value}
        onChange={e => onChange(Number(e.target.value))}
        disabled={disabled}
        style={{ width: "100%", accentColor: C.accent, cursor: disabled ? "not-allowed" : "pointer" }} />
    </div>
  );

  // ─── RENDER ───────────────────────────────────────────────────────────────
  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100vh", background: C.bg, color: C.text, fontFamily: mono, overflow: "hidden", minWidth: 900 }}>

      {/* ══ HEADER ══ */}
      <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 20px", borderBottom: `1px solid ${C.panelBorder}`, background: C.panel, flexShrink: 0 }}>
        <div>
          <h1 style={{ fontFamily: raj, fontSize: 20, fontWeight: 700, color: C.accent, letterSpacing: 5, margin: 0 }}>TSP SOLVER</h1>
          <div style={{ fontSize: 9, color: C.muted, letterSpacing: 3, marginTop: 1 }}>GENETIC ALGORITHM · TRAVELING SALESMAN PROBLEM</div>
        </div>
        <div style={{ display: "flex", gap: 24, alignItems: "center" }}>
          <div style={{ textAlign: "center" }}>
            <div style={{ fontSize: 8, color: C.muted, letterSpacing: 2 }}>CITIES</div>
            <div style={{ fontSize: 18, color: C.gold, fontFamily: mono, lineHeight: 1 }}>{cities.length}</div>
          </div>
          <div style={{ textAlign: "center" }}>
            <div style={{ fontSize: 8, color: C.muted, letterSpacing: 2 }}>GENERATION</div>
            <div style={{ fontSize: 18, color: C.accent, fontFamily: mono, lineHeight: 1 }}>{generation}<span style={{ fontSize: 11, color: C.muted }}>/{maxGen}</span></div>
          </div>
          {bestDist > 0 && (
            <div style={{ textAlign: "center" }}>
              <div style={{ fontSize: 8, color: C.muted, letterSpacing: 2 }}>BEST DIST</div>
              <div style={{ fontSize: 18, color: C.green, fontFamily: mono, lineHeight: 1 }}>{bestDist.toFixed(0)}</div>
            </div>
          )}
          <div style={{ padding: "5px 14px", border: `1px solid ${statusColor}40`, color: statusColor, fontSize: 9, letterSpacing: 2, fontFamily: raj, fontWeight: 700, borderRadius: 2 }}>
            {statusLabel}
          </div>
        </div>
      </header>

      {/* ══ BODY ══ */}
      <div style={{ display: "flex", flex: 1, overflow: "hidden", minHeight: 0 }}>

        {/* ── LEFT SIDEBAR ── */}
        <aside style={{ width: 215, background: C.panel, borderRight: `1px solid ${C.panelBorder}`, padding: 14, display: "flex", flexDirection: "column", gap: 12, overflowY: "auto", flexShrink: 0 }}>

          {/* Config */}
          <div>
            <SLabel>GA PARAMETERS</SLabel>
            <Slider label="POPULATION" value={popSize} min={20} max={300} step={10} onChange={setPopSize} disabled={isRunning} />
            <Slider label="GENERATIONS" value={maxGen} min={100} max={2000} step={100} onChange={setMaxGen} disabled={isRunning} />
            <Slider label="MUTATION RATE" value={mutRate} min={0.001} max={0.12} step={0.001} onChange={setMutRate} disabled={isRunning} unit="%" />
          </div>

          {/* Controls */}
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <SLabel>CONTROLS</SLabel>
            <ActionBtn primary onClick={startGA} disabled={isRunning || cities.length < 3}>▶ RUN OPTIMIZATION</ActionBtn>
            <ActionBtn danger onClick={stopGA} disabled={!isRunning}>■ STOP</ActionBtn>
            <ActionBtn onClick={resetGA}>↺ RESET GA</ActionBtn>
            <ActionBtn onClick={clearAll}>✕ CLEAR ALL</ActionBtn>
          </div>

          {/* Quick gen */}
          <div>
            <SLabel>QUICK GENERATE</SLabel>
            <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
              {[10, 20, 40, 60].map(n => (
                <button key={n} onClick={() => generateRandom(n)} disabled={isRunning}
                  style={{ flex: "1 0 40px", padding: "6px 0", background: "transparent", color: C.mutedLight, border: `1px solid ${C.panelBorder}`, borderRadius: 2, fontFamily: mono, fontSize: 10, cursor: isRunning ? "not-allowed" : "pointer" }}>
                  {n}
                </button>
              ))}
            </div>
          </div>

          {/* City list */}
          <div style={{ flex: 1, minHeight: 0 }}>
            <SLabel>NODE LIST ({cities.length})</SLabel>
            {cities.length === 0 ? (
              <div style={{ fontSize: 10, color: C.muted, textAlign: "center", padding: "14px 6px", border: `1px dashed ${C.panelBorder}`, borderRadius: 2, lineHeight: 2 }}>
                Click on map<br />or use Quick Generate
              </div>
            ) : (
              <div style={{ maxHeight: 170, overflowY: "auto" }}>
                {cities.map(c => (
                  <div key={c.id} style={{ display: "flex", justifyContent: "space-between", fontSize: 9, color: C.muted, padding: "2px 0", borderBottom: `1px solid ${C.panelBorder}20` }}>
                    <span style={{ color: C.gold }}>#{String(c.id).padStart(2, "0")}</span>
                    <span>{Math.round(c.x)},{Math.round(c.y)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Algorithm legend */}
          <div style={{ fontSize: 9, color: C.muted, lineHeight: 1.8, borderTop: `1px solid ${C.panelBorder}`, paddingTop: 10 }}>
            <div style={{ color: C.orange, marginBottom: 4, fontSize: 8, letterSpacing: 2, fontFamily: raj, fontWeight: 700 }}>OPERATORS</div>
            <div>Selection: <span style={{ color: C.text }}>Tournament k=5</span></div>
            <div>Crossover: <span style={{ color: C.text }}>Ordered OX</span></div>
            <div>Mutation: <span style={{ color: C.text }}>Swap</span></div>
            <div>Elitism: <span style={{ color: C.text }}>Top 2 survive</span></div>
            <div>Batch: <span style={{ color: C.text }}>{Math.max(1, Math.ceil(popSize / 60))} gen/frame</span></div>
          </div>
        </aside>

        {/* ── CENTER CANVAS ── */}
        <main style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, overflow: "hidden" }}>
          <div style={{ flex: 1, position: "relative", cursor: isRunning ? "not-allowed" : "crosshair", overflow: "hidden" }}>
            <svg
              viewBox={`0 0 ${VW} ${VH}`}
              style={{ width: "100%", height: "100%", display: "block" }}
              onClick={handleCanvasClick}
            >
              {/* Background */}
              <rect width={VW} height={VH} fill={C.bg} />
              {svgGrid}

              {/* Corner brackets */}
              {[[0,0],[VW,0],[0,VH],[VW,VH]].map(([cx,cy], i) => {
                const sx = cx === 0 ? 1 : -1, sy = cy === 0 ? 1 : -1;
                return (
                  <g key={i} stroke={C.accent} strokeWidth={1.5} opacity={0.4} fill="none">
                    <line x1={cx} y1={cy} x2={cx + sx * 16} y2={cy} />
                    <line x1={cx} y1={cy} x2={cx} y2={cy + sy * 16} />
                  </g>
                );
              })}

              {/* KNN graph edges (P2P mode) */}
              {knnEdges.map(([i, j], idx) => (
                <line key={idx}
                  x1={cities[i].x} y1={cities[i].y}
                  x2={cities[j].x} y2={cities[j].y}
                  stroke={C.muted} strokeWidth={0.5} strokeOpacity={0.15} />
              ))}

              {/* Current evolving route */}
              {currPolyline && (
                <polyline points={currPolyline} fill="none"
                  stroke={C.orange} strokeWidth={1} strokeOpacity={0.2} strokeDasharray="6 4" />
              )}

              {/* Best TSP route */}
              {bestPolyline && (
                <polyline points={bestPolyline} fill="none"
                  stroke={C.green} strokeWidth={2} strokeOpacity={0.85} strokeLinejoin="round" />
              )}

              {/* P2P shortest path */}
              {p2pPolyline && showP2p && (
                <polyline points={p2pPolyline} fill="none"
                  stroke={C.accent} strokeWidth={3.5} strokeOpacity={0.9}
                  strokeDasharray="10 5" strokeLinecap="round" strokeLinejoin="round" />
              )}

              {/* City nodes */}
              {cities.map(c => {
                const isSrc = showP2p && c.id === fromId;
                const isDst = showP2p && c.id === toId;
                const isOnPath = showP2p && p2pResult?.path.includes(c.id);
                const r = isSrc || isDst ? 8 : 5;
                const fill = isSrc ? C.accent : isDst ? C.pink : C.gold;
                return (
                  <g key={c.id}>
                    {(isSrc || isDst) && (
                      <circle cx={c.x} cy={c.y} r={15} fill="none" stroke={fill} strokeWidth={1} strokeOpacity={0.3} strokeDasharray="3 3" />
                    )}
                    {isOnPath && !isSrc && !isDst && (
                      <circle cx={c.x} cy={c.y} r={9} fill="none" stroke={C.accent} strokeWidth={1} strokeOpacity={0.5} />
                    )}
                    <circle cx={c.x} cy={c.y} r={r}
                      fill={fill} stroke={isOnPath ? C.accent : "#000"}
                      strokeWidth={isOnPath ? 1.5 : 0.8} fillOpacity={0.9} />
                    <text x={c.x + 9} y={c.y + 4} fontSize={9} fill={C.text} fontFamily={mono} opacity={0.7}>
                      {c.id}
                    </text>
                  </g>
                );
              })}

              {/* Empty state */}
              {cities.length === 0 && (
                <g>
                  <circle cx={VW / 2} cy={VH / 2} r={45} fill="none" stroke={C.panelBorder} strokeWidth={1} strokeDasharray="6 4" />
                  <circle cx={VW / 2} cy={VH / 2} r={8} fill={C.muted} fillOpacity={0.3} />
                  <line x1={VW / 2} y1={VH / 2 - 55} x2={VW / 2} y2={VH / 2 - 40} stroke={C.muted} strokeWidth={1} />
                  <text x={VW / 2} y={VH / 2 - 65} textAnchor="middle" fill={C.muted} fontSize={10} fontFamily={raj} fontWeight={700} letterSpacing={4}>
                    CLICK TO PLACE NODES
                  </text>
                  <text x={VW / 2} y={VH / 2 - 48} textAnchor="middle" fill={C.muted} fontSize={9} fontFamily={mono}>
                    or use Quick Generate
                  </text>
                </g>
              )}
            </svg>
          </div>

          {/* Progress bar */}
          <div style={{ height: 2, background: C.panelBorder, flexShrink: 0 }}>
            <div style={{ height: "100%", width: `${progress}%`, background: `linear-gradient(90deg, ${C.green}, ${C.accent})`, transition: "width 0.1s linear" }} />
          </div>

          {/* Legend */}
          <div style={{ display: "flex", gap: 20, padding: "7px 16px", background: C.panel, borderTop: `1px solid ${C.panelBorder}`, fontSize: 9, color: C.muted, flexShrink: 0, alignItems: "center" }}>
            <LegendDot color={C.green} label="BEST TSP ROUTE" />
            <LegendDot color={C.orange} label="CURRENT GENERATION" dashed />
            {showP2p && <LegendDot color={C.accent} label={`PATH #${fromId}→#${toId}`} dashed />}
            {showP2p && <LegendDot color={C.muted} label="KNN GRAPH (K=5)" opacity={0.4} />}
            <div style={{ marginLeft: "auto", fontSize: 9, color: C.muted }}>MIN 3 NODES TO OPTIMIZE</div>
          </div>
        </main>

        {/* ── RIGHT SIDEBAR ── */}
        <aside style={{ width: 258, background: C.panel, borderLeft: `1px solid ${C.panelBorder}`, padding: 14, display: "flex", flexDirection: "column", gap: 14, overflowY: "auto", flexShrink: 0 }}>

          {/* Stats grid */}
          <div>
            <SLabel>STATISTICS</SLabel>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 7 }}>
              <StatBox label="BEST DISTANCE" value={bestDist > 0 ? bestDist.toFixed(0) : "---"} color={C.green} />
              <StatBox label="GENERATION" value={generation || "---"} color={C.accent} />
              <StatBox label="POPULATION" value={popSize} color={C.text} />
              <StatBox label="PROGRESS" value={`${Math.round(progress)}%`} color={isDone ? C.accent : C.orange} />
            </div>
          </div>

          {/* ── POINT-TO-POINT FINDER ── */}
          <div>
            <SLabel accent={C.accent}>SHORTEST PATH FINDER</SLabel>
            <div style={{ fontSize: 9, color: C.muted, marginBottom: 10, lineHeight: 1.7 }}>
              Dijkstra on KNN graph (K=5 nearest neighbors). Forces multi-hop routing — more realistic than direct connection.
            </div>

            <div style={{ display: "flex", gap: 6, marginBottom: 8 }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 8, color: C.accent, letterSpacing: 2, marginBottom: 4 }}>FROM</div>
                <select value={fromId} onChange={e => setFromId(Number(e.target.value))}
                  style={{ width: "100%", background: C.bg, border: `1px solid ${C.panelBorder}`, color: C.text, padding: "5px 6px", fontSize: 11, fontFamily: mono, borderRadius: 2, outline: "none" }}>
                  <option value={-1}>City…</option>
                  {cities.map(c => <option key={c.id} value={c.id}>#{c.id}</option>)}
                </select>
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 8, color: C.pink, letterSpacing: 2, marginBottom: 4 }}>TO</div>
                <select value={toId} onChange={e => setToId(Number(e.target.value))}
                  style={{ width: "100%", background: C.bg, border: `1px solid ${C.panelBorder}`, color: C.text, padding: "5px 6px", fontSize: 11, fontFamily: mono, borderRadius: 2, outline: "none" }}>
                  <option value={-1}>City…</option>
                  {cities.map(c => <option key={c.id} value={c.id}>#{c.id}</option>)}
                </select>
              </div>
            </div>

            <button
              onClick={findShortestPath}
              disabled={fromId < 0 || toId < 0 || fromId === toId || cities.length < 2}
              style={{
                width: "100%", padding: "9px",
                background: fromId >= 0 && toId >= 0 && fromId !== toId ? "rgba(0,229,255,0.06)" : "transparent",
                color: fromId >= 0 && toId >= 0 && fromId !== toId ? C.accent : C.muted,
                border: `1px solid ${fromId >= 0 && toId >= 0 && fromId !== toId ? C.accent : C.panelBorder}`,
                borderRadius: 3, fontFamily: mono, fontSize: 10, letterSpacing: 1,
                cursor: fromId >= 0 && toId >= 0 && fromId !== toId ? "pointer" : "not-allowed",
                opacity: fromId >= 0 && toId >= 0 && fromId !== toId ? 1 : 0.4,
              }}>
              ⬡ FIND SHORTEST PATH
            </button>

            {/* P2P result panel */}
            {p2pResult && showP2p && (
              <div style={{ marginTop: 10, padding: 12, background: "rgba(0,229,255,0.04)", border: `1px solid rgba(0,229,255,0.2)`, borderRadius: 3 }}>
                <div style={{ fontSize: 8, color: C.accent, letterSpacing: 2, marginBottom: 10, fontFamily: raj, fontWeight: 700 }}>DIJKSTRA RESULT</div>
                {p2pResult.path.length === 0 ? (
                  <div style={{ fontSize: 10, color: C.red, lineHeight: 1.7 }}>
                    No path found. The graph may be disconnected. Try adding more cities or use Quick Generate for a denser map.
                  </div>
                ) : (
                  <>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, marginBottom: 10 }}>
                      <div style={{ background: C.bg, border: `1px solid ${C.panelBorder}`, borderRadius: 2, padding: "6px 8px" }}>
                        <div style={{ fontSize: 8, color: C.muted, letterSpacing: 1 }}>DISTANCE</div>
                        <div style={{ fontSize: 15, color: C.accent, fontFamily: mono }}>{p2pResult.distance.toFixed(1)}</div>
                      </div>
                      <div style={{ background: C.bg, border: `1px solid ${C.panelBorder}`, borderRadius: 2, padding: "6px 8px" }}>
                        <div style={{ fontSize: 8, color: C.muted, letterSpacing: 1 }}>HOPS</div>
                        <div style={{ fontSize: 15, color: C.text, fontFamily: mono }}>{p2pResult.path.length - 1}</div>
                      </div>
                    </div>

                    <div style={{ fontSize: 8, color: C.muted, letterSpacing: 2, marginBottom: 6 }}>ROUTE:</div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 3, alignItems: "center", marginBottom: 10 }}>
                      {p2pResult.path.map((id, idx) => (
                        <span key={idx} style={{ display: "flex", alignItems: "center", gap: 2 }}>
                          {idx > 0 && <span style={{ color: C.muted, fontSize: 10 }}>›</span>}
                          <span style={{
                            padding: "2px 6px", borderRadius: 2, fontSize: 10, fontFamily: mono,
                            background: idx === 0 ? "rgba(0,229,255,0.12)" : idx === p2pResult.path.length - 1 ? "rgba(255,77,166,0.12)" : "rgba(255,200,69,0.08)",
                            color: idx === 0 ? C.accent : idx === p2pResult.path.length - 1 ? C.pink : C.gold,
                            border: `1px solid ${idx === 0 ? "rgba(0,229,255,0.3)" : idx === p2pResult.path.length - 1 ? "rgba(255,77,166,0.3)" : "rgba(255,200,69,0.2)"}`,
                          }}>
                            #{id}
                          </span>
                        </span>
                      ))}
                    </div>

                    <button onClick={() => setShowP2p(false)}
                      style={{ width: "100%", padding: "5px", background: "transparent", color: C.muted, border: `1px solid ${C.panelBorder}`, borderRadius: 2, fontFamily: mono, fontSize: 9, cursor: "pointer", letterSpacing: 1 }}>
                      HIDE PATH
                    </button>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Best route sequence */}
          {bestRoute.length > 0 && (
            <div>
              <SLabel>BEST TSP SEQUENCE</SLabel>
              <div style={{ background: C.bg, border: `1px solid ${C.panelBorder}`, borderRadius: 2, padding: 10, maxHeight: 110, overflowY: "auto", fontSize: 9, color: C.muted, lineHeight: 2.2, wordBreak: "break-all" }}>
                {[...bestRoute, bestRoute[0]].map((id, idx) => (
                  <span key={idx}>
                    {idx > 0 && <span style={{ color: C.panelBorder }}> → </span>}
                    <span style={{ color: C.green }}>#{id}</span>
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Perf notes */}
          <div style={{ fontSize: 9, color: C.muted, lineHeight: 1.9, borderTop: `1px solid ${C.panelBorder}`, paddingTop: 10 }}>
            <div style={{ color: C.orange, fontSize: 8, letterSpacing: 2, fontFamily: raj, fontWeight: 700, marginBottom: 4 }}>PERFORMANCE NOTES</div>
            <div>· {Math.max(1, Math.ceil(popSize / 60))} gens/frame via setTimeout(fn, 16)</div>
            <div>· OX crossover uses Set → O(n)</div>
            <div>· React state updated once/frame</div>
            <div>· Polylines via useMemo</div>
            <div>· Next step: Web Worker offload</div>
          </div>
        </aside>
      </div>
    </div>
  );
}

// ── Tiny presentational components ────────────────────────────────────────
function LegendDot({ color, label, dashed, opacity = 1 }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
      <svg width={22} height={8} style={{ flexShrink: 0 }}>
        {dashed
          ? <line x1={0} y1={4} x2={22} y2={4} stroke={color} strokeWidth={2} strokeDasharray="5 3" opacity={opacity} />
          : <line x1={0} y1={4} x2={22} y2={4} stroke={color} strokeWidth={2.5} opacity={opacity} />}
      </svg>
      <span style={{ color, opacity, fontSize: 9 }}>{label}</span>
    </div>
  );
}