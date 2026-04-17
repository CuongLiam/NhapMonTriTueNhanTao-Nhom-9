import { useEffect, useMemo, useRef, useState } from 'react'
import CanvasDisplay from './CanvasDisplay'
import CityToCityPath from './CityToCityPath'
import { GAEngine } from './GAEngine'
import type { GAControlConfig, GASnapshot, Point } from './types'

const CANVAS_WIDTH = 800
const CANVAS_HEIGHT = 600
const MAX_CITY_COUNT = 120
const DEFAULT_RANDOM_CITY_COUNT = 24
const GENERATIONS_PER_SECOND = 30

const INITIAL_CONTROL_CONFIG: GAControlConfig = {
  populationSize: 120,
  mutationRate: 0.08,
  crossoverRate: 0.9,
}

const EMPTY_SNAPSHOT: GASnapshot = {
  generation: 0,
  currentBest: null,
  globalBest: null,
  populationSize: 0,
}

function toEngineConfig(control: GAControlConfig) {
  const tournamentSize = Math.max(2, Math.round(control.populationSize * 0.08))
  const elitismCount = Math.max(1, Math.round(control.populationSize * 0.02))

  return {
    ...control,
    tournamentSize,
    elitismCount,
  }
}

function formatDistance(value: number | null): string {
  if (value === null) {
    return '--'
  }

  return value.toFixed(2)
}

export default function App() {
  const engineRef = useRef(new GAEngine())
  const frameRef = useRef<number | null>(null)
  const lastStepTimeRef = useRef(0)

  const [cities, setCities] = useState<Point[]>([])
  const [control, setControl] = useState<GAControlConfig>(INITIAL_CONTROL_CONFIG)
  const [snapshot, setSnapshot] = useState<GASnapshot>(EMPTY_SNAPSHOT)
  const [bestRoute, setBestRoute] = useState<number[] | null>(null)
  const [highlightPath, setHighlightPath] = useState<number[] | null>(null)
  const [isRunning, setIsRunning] = useState(false)
  const [randomCityCount, setRandomCityCount] = useState(DEFAULT_RANDOM_CITY_COUNT)

  const engineTuning = useMemo(() => toEngineConfig(control), [control])

  const syncSnapshot = (next: GASnapshot) => {
    setSnapshot(next)
    setBestRoute(next.globalBest?.chromosome ?? null)
  }

  const initializeEngineWithCities = (nextCities: Point[]) => {
    engineRef.current.updateConfig(engineTuning)
    const nextSnapshot = engineRef.current.initialize(nextCities)
    syncSnapshot(nextSnapshot)
  }

  useEffect(() => {
    engineRef.current.updateConfig(engineTuning)
  }, [engineTuning])

  useEffect(() => {
    if (!isRunning) {
      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current)
        frameRef.current = null
      }
      return
    }

    const frameInterval = 1000 / GENERATIONS_PER_SECOND

    const animate = (timestamp: number) => {
      if (timestamp - lastStepTimeRef.current >= frameInterval) {
        const nextSnapshot = engineRef.current.step()
        syncSnapshot(nextSnapshot)
        lastStepTimeRef.current = timestamp
      }

      frameRef.current = requestAnimationFrame(animate)
    }

    frameRef.current = requestAnimationFrame(animate)

    return () => {
      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current)
        frameRef.current = null
      }
    }
  }, [isRunning])

  const handleAddCity = (point: Point) => {
    if (cities.length >= MAX_CITY_COUNT) {
      return
    }

    const nextCities = [...cities, point]
    setIsRunning(false)
    setHighlightPath(null)
    setCities(nextCities)
    initializeEngineWithCities(nextCities)
  }

  const handleGenerateRandomCities = () => {
    const cityCount = Math.max(4, Math.min(MAX_CITY_COUNT, Math.round(randomCityCount)))
    const padding = 28

    const nextCities = Array.from({ length: cityCount }, () => ({
      x: padding + Math.random() * (CANVAS_WIDTH - padding * 2),
      y: padding + Math.random() * (CANVAS_HEIGHT - padding * 2),
    }))

    setIsRunning(false)
    setHighlightPath(null)
    setCities(nextCities)
    initializeEngineWithCities(nextCities)
  }

  const handleStart = () => {
    if (cities.length < 2) {
      return
    }

    if (snapshot.populationSize === 0) {
      initializeEngineWithCities(cities)
    }

    lastStepTimeRef.current = performance.now()
    setIsRunning(true)
  }

  const handlePause = () => {
    setIsRunning(false)
  }

  const handleReset = () => {
    setIsRunning(false)
    setHighlightPath(null)

    if (cities.length === 0) {
      syncSnapshot(engineRef.current.initialize([]))
      return
    }

    initializeEngineWithCities(cities)
  }

  const handleClearCities = () => {
    setIsRunning(false)
    setHighlightPath(null)
    setCities([])
    syncSnapshot(engineRef.current.initialize([]))
  }

  const updateControl = <K extends keyof GAControlConfig>(key: K, value: number) => {
    setControl((prev) => ({
      ...prev,
      [key]: value,
    }))
  }

  const bestDistance = snapshot.globalBest?.distance ?? null

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,#dff4ff_0%,#fff8dd_45%,#ffffff_100%)] text-slate-900">
      <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-6 px-4 py-6 md:px-8 md:py-10">
        <header className="rounded-3xl border border-slate-200/90 bg-white/80 p-6 shadow-[0_20px_80px_-45px_rgba(15,23,42,0.45)] backdrop-blur-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-teal-700">
            Genetic Algorithm Visual Lab
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 md:text-4xl">
            Traveling Salesman Problem Visualizer
          </h1>
          <p className="mt-3 max-w-3xl text-sm leading-relaxed text-slate-600 md:text-base">
            Click de dat thanh pho hoac tao ngau nhien. Moi generation se cap nhat
            duong di tot nhat de ban quan sat qua trinh tien hoa cua GA.
          </p>
        </header>

        <div className="grid gap-6 xl:grid-cols-[340px_minmax(0,1fr)]">
          <aside className="rounded-3xl border border-slate-200 bg-white/90 p-5 shadow-[0_25px_80px_-48px_rgba(15,23,42,0.5)] backdrop-blur-sm">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-xs uppercase tracking-wider text-slate-500">Generation</p>
                <p className="mt-1 text-2xl font-bold text-slate-900">{snapshot.generation}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-xs uppercase tracking-wider text-slate-500">Best Distance</p>
                <p className="mt-1 text-2xl font-bold text-slate-900">{formatDistance(bestDistance)}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-xs uppercase tracking-wider text-slate-500">Cities</p>
                <p className="mt-1 text-xl font-bold text-slate-900">{cities.length}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-xs uppercase tracking-wider text-slate-500">Population</p>
                <p className="mt-1 text-xl font-bold text-slate-900">{control.populationSize}</p>
              </div>
            </div>

            <div className="mt-5 space-y-4">
              <label className="block">
                <div className="mb-1 flex items-center justify-between text-sm font-medium text-slate-700">
                  <span>Population Size</span>
                  <span>{control.populationSize}</span>
                </div>
                <input
                  type="range"
                  min={20}
                  max={400}
                  step={1}
                  value={control.populationSize}
                  onChange={(event) => updateControl('populationSize', Number(event.target.value))}
                  className="w-full accent-teal-600"
                />
              </label>

              <label className="block">
                <div className="mb-1 flex items-center justify-between text-sm font-medium text-slate-700">
                  <span>Mutation Rate</span>
                  <span>{control.mutationRate.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={0.5}
                  step={0.01}
                  value={control.mutationRate}
                  onChange={(event) => updateControl('mutationRate', Number(event.target.value))}
                  className="w-full accent-orange-500"
                />
              </label>

              <label className="block">
                <div className="mb-1 flex items-center justify-between text-sm font-medium text-slate-700">
                  <span>Crossover Rate</span>
                  <span>{control.crossoverRate.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0.4}
                  max={1}
                  step={0.01}
                  value={control.crossoverRate}
                  onChange={(event) => updateControl('crossoverRate', Number(event.target.value))}
                  className="w-full accent-blue-600"
                />
              </label>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleStart}
                disabled={isRunning || cities.length < 2}
                className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:bg-slate-300"
              >
                Start
              </button>
              <button
                type="button"
                onClick={handlePause}
                disabled={!isRunning}
                className="rounded-xl bg-amber-500 px-4 py-2 text-sm font-semibold text-white transition hover:bg-amber-600 disabled:cursor-not-allowed disabled:bg-slate-300"
              >
                Pause
              </button>
              <button
                type="button"
                onClick={handleReset}
                disabled={cities.length < 2}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:text-slate-400"
              >
                Reset
              </button>
              <button
                type="button"
                onClick={handleClearCities}
                disabled={cities.length === 0}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:text-slate-400"
              >
                Clear
              </button>
            </div>

            <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-3">
              <label className="mb-2 flex items-center justify-between text-sm font-medium text-slate-700">
                <span>Random Cities</span>
                <span>{randomCityCount}</span>
              </label>
              <input
                type="range"
                min={4}
                max={90}
                step={1}
                value={randomCityCount}
                onChange={(event) => setRandomCityCount(Number(event.target.value))}
                className="w-full accent-sky-600"
              />
              <button
                type="button"
                onClick={handleGenerateRandomCities}
                className="mt-3 w-full rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-sky-700"
              >
                Generate Random Cities
              </button>
            </div>

            <CityToCityPath
              cities={cities}
              bestRoute={bestRoute}
              onHighlightPath={setHighlightPath}
            />

            <p className="mt-4 text-xs leading-relaxed text-slate-500">
              Engine dang su dung Tournament Selection + Ordered Crossover + Swap
              Mutation. Toc do mo phong: {GENERATIONS_PER_SECOND} generation/giay.
            </p>
          </aside>

          <section className="rounded-3xl border border-slate-200 bg-white/90 p-4 shadow-[0_25px_90px_-52px_rgba(15,23,42,0.55)] md:p-6">
            <div className="overflow-x-auto pb-2">
              <div className="min-w-[800px]">
                <CanvasDisplay
                  width={CANVAS_WIDTH}
                  height={CANVAS_HEIGHT}
                  cities={cities}
                  route={bestRoute}
                  highlightPath={highlightPath}
                  onAddCity={handleAddCity}
                />
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
