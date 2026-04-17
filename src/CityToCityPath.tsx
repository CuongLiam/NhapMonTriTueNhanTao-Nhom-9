import { useState } from 'react'
import type { Point } from './types'

interface CityToCityPathProps {
  cities: Point[]
  onHighlightPath?: (path: number[] | null) => void
}

interface CityPathResult {
  path: number[]
  distance: number
  hops: number
  k: number
}

function formatDistance(value: number): string {
  if (!Number.isFinite(value)) {
    return '--'
  }

  return value.toFixed(2)
}

function euclideanDistance(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y)
}

function buildKNNGraph(cities: Point[], k: number): Array<Array<{ to: number; dist: number }>> {
  return Array.from({ length: cities.length }, (_, sourceIndex) => {
    const neighbors: Array<{ to: number; dist: number }> = []

    for (let targetIndex = 0; targetIndex < cities.length; targetIndex += 1) {
      if (sourceIndex === targetIndex) {
        continue
      }

      neighbors.push({
        to: targetIndex,
        dist: euclideanDistance(cities[sourceIndex], cities[targetIndex]),
      })
    }

    neighbors.sort((a, b) => a.dist - b.dist)
    return neighbors.slice(0, Math.min(k, neighbors.length))
  })
}

function dijkstraKNN(cities: Point[], fromCity: number, toCity: number, k: number): CityPathResult {
  if (fromCity === toCity) {
    return {
      path: [fromCity],
      distance: 0,
      hops: 0,
      k,
    }
  }

  const graph = buildKNNGraph(cities, k)
  const cityCount = cities.length
  const distance = new Array<number>(cityCount).fill(Number.POSITIVE_INFINITY)
  const previous = new Array<number>(cityCount).fill(-1)
  const unvisited = new Set<number>(Array.from({ length: cityCount }, (_, index) => index))

  distance[fromCity] = 0

  while (unvisited.size > 0) {
    let current = -1

    unvisited.forEach((cityIndex) => {
      if (current === -1 || distance[cityIndex] < distance[current]) {
        current = cityIndex
      }
    })

    if (current === -1 || distance[current] === Number.POSITIVE_INFINITY) {
      break
    }

    if (current === toCity) {
      break
    }

    unvisited.delete(current)

    graph[current].forEach((edge) => {
      const candidate = distance[current] + edge.dist

      if (candidate < distance[edge.to]) {
        distance[edge.to] = candidate
        previous[edge.to] = current
      }
    })
  }

  if (distance[toCity] === Number.POSITIVE_INFINITY) {
    return {
      path: [],
      distance: Number.POSITIVE_INFINITY,
      hops: 0,
      k,
    }
  }

  const path: number[] = []

  for (let node = toCity; node !== -1; node = previous[node]) {
    path.unshift(node)
  }

  return {
    path,
    distance: distance[toCity],
    hops: Math.max(0, path.length - 1),
    k,
  }
}

export default function CityToCityPath({
  cities,
  onHighlightPath,
}: CityToCityPathProps) {
  const [fromCity, setFromCity] = useState('')
  const [toCity, setToCity] = useState('')
  const [result, setResult] = useState<CityPathResult | null>(null)
  const [showPath, setShowPath] = useState(false)

  const handleFindPath = () => {
    if (cities.length < 2) {
      onHighlightPath?.(null)
      return
    }

    const parsedFrom = Number(fromCity)
    const parsedTo = Number(toCity)

    if (!Number.isFinite(parsedFrom) || !Number.isFinite(parsedTo)) {
      onHighlightPath?.(null)
      return
    }

    const maxCityIndex = cities.length - 1
    const normalizedFrom = Math.max(0, Math.min(maxCityIndex, Math.round(parsedFrom)))
    const normalizedTo = Math.max(0, Math.min(maxCityIndex, Math.round(parsedTo)))
    const k = Math.min(5, maxCityIndex)

    if (normalizedFrom === normalizedTo) {
      setResult({
        path: [normalizedFrom],
        distance: 0,
        hops: 0,
        k,
      })
      setShowPath(false)
      onHighlightPath?.(null)
      return
    }

    const shortestPath = dijkstraKNN(cities, normalizedFrom, normalizedTo, k)
    const canVisualizePath = shortestPath.path.length > 1 && Number.isFinite(shortestPath.distance)

    setResult(shortestPath)
    setShowPath(canVisualizePath)
    onHighlightPath?.(canVisualizePath ? shortestPath.path : null)
  }

  const handleHidePath = () => {
    setShowPath(false)
    onHighlightPath?.(null)
  }

  const handleClearResult = () => {
    setResult(null)
    setShowPath(false)
    onHighlightPath?.(null)
  }

  const queryDisabled =
    cities.length < 2 ||
    fromCity.trim() === '' ||
    toCity.trim() === '' ||
    fromCity === toCity

  return (
    <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-3">
      <p className="text-sm font-semibold text-slate-800">City-to-City Shortest Path</p>
      <p className="mt-1 text-xs leading-relaxed text-slate-500">
        Dijkstra tren KNN graph (k=5). Vi du: tim duong di ngan nhat tu city 9 den city 40.
      </p>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <label className="text-xs text-slate-600">
          From
          <select
            value={fromCity}
            onChange={(event) => setFromCity(event.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-800 outline-none ring-teal-500 focus:ring-2"
          >
            <option value="">City...</option>
            {cities.map((_, index) => (
              <option key={`${index}-from`} value={index}>
                #{index}
              </option>
            ))}
          </select>
        </label>

        <label className="text-xs text-slate-600">
          To
          <select
            value={toCity}
            onChange={(event) => setToCity(event.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-800 outline-none ring-teal-500 focus:ring-2"
          >
            <option value="">City...</option>
            {cities.map((_, index) => (
              <option key={`${index}-to`} value={index}>
                #{index}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={handleFindPath}
          disabled={queryDisabled}
          className="rounded-xl bg-emerald-600 px-3 py-2 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-slate-300"
        >
          Find Path
        </button>
        <button
          type="button"
          onClick={handleHidePath}
          disabled={!showPath}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:text-slate-400"
        >
          Hide Path
        </button>
      </div>

      {result ? (
        <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
          <p>
            Distance: {formatDistance(result.distance)} | Hops: {result.hops} | K={result.k}
          </p>
          {result.path.length > 0 ? (
            <p className="mt-1 break-words text-[11px] text-emerald-800">
              Route: {result.path.map((index) => `#${index}`).join(' -> ')}
            </p>
          ) : (
            <p className="mt-1 text-[11px] text-red-700">
              Khong tim thay duong di tren KNN graph.
            </p>
          )}

          <button
            type="button"
            onClick={handleClearResult}
            className="mt-2 rounded-lg border border-emerald-300 bg-white px-2 py-1 text-[11px] font-semibold text-emerald-800 transition hover:bg-emerald-100"
          >
            Clear Result
          </button>
        </div>
      ) : (
        <p className="mt-3 text-xs text-slate-500">
          {queryDisabled
            ? 'Chon 2 city khac nhau de tim duong di.'
            : 'Nhan Find Path de ve duong di ngan nhat giua 2 city.'}
        </p>
      )}
    </div>
  )
}
