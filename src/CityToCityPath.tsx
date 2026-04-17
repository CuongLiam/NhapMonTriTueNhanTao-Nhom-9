import { useEffect, useMemo, useState } from 'react'
import type { Point } from './types'

interface CityToCityPathProps {
  cities: Point[]
  bestRoute: number[] | null
  onHighlightPath?: (path: number[] | null) => void
}

interface CityPathResult {
  fromCity: number
  toCity: number
  path: number[]
  distance: number
}

interface CityPairQuery {
  fromCity: number
  toCity: number
}

function clampIndex(value: number, maxIndex: number): number {
  if (Number.isNaN(value)) {
    return 0
  }

  return Math.max(0, Math.min(maxIndex, Math.round(value)))
}

function edgeDistance(cities: Point[], current: number, next: number): number {
  const currentCity = cities[current]
  const nextCity = cities[next]

  if (!currentCity || !nextCity) {
    return Number.POSITIVE_INFINITY
  }

  return Math.hypot(nextCity.x - currentCity.x, nextCity.y - currentCity.y)
}

function findShortestArcOnBestTour(
  cities: Point[],
  bestRoute: number[] | null,
  fromCity: number,
  toCity: number,
): CityPathResult | null {
  if (!bestRoute || bestRoute.length < 2 || cities.length < 2) {
    return null
  }

  const cityToPosition = new Map<number, number>()

  bestRoute.forEach((cityIndex, position) => {
    cityToPosition.set(cityIndex, position)
  })

  const fromPosition = cityToPosition.get(fromCity)
  const toPosition = cityToPosition.get(toCity)

  if (fromPosition === undefined || toPosition === undefined) {
    return null
  }

  if (fromCity === toCity) {
    return {
      fromCity,
      toCity,
      path: [fromCity],
      distance: 0,
    }
  }

  const routeSize = bestRoute.length

  const walkArc = (step: 1 | -1): CityPathResult => {
    const path = [bestRoute[fromPosition]]
    let distance = 0
    let currentPosition = fromPosition

    while (currentPosition !== toPosition) {
      const nextPosition = (currentPosition + step + routeSize) % routeSize
      const currentCityIndex = bestRoute[currentPosition]
      const nextCityIndex = bestRoute[nextPosition]

      distance += edgeDistance(cities, currentCityIndex, nextCityIndex)
      path.push(nextCityIndex)
      currentPosition = nextPosition
    }

    return {
      fromCity,
      toCity,
      path,
      distance,
    }
  }

  const forwardArc = walkArc(1)
  const backwardArc = walkArc(-1)

  if (forwardArc.distance <= backwardArc.distance) {
    return forwardArc
  }

  return backwardArc
}

function formatDistance(value: number): string {
  if (!Number.isFinite(value)) {
    return '--'
  }

  return value.toFixed(2)
}

export default function CityToCityPath({
  cities,
  bestRoute,
  onHighlightPath,
}: CityToCityPathProps) {
  const [fromCity, setFromCity] = useState(0)
  const [toCity, setToCity] = useState(1)
  const [activeQuery, setActiveQuery] = useState<CityPairQuery | null>(null)

  const maxIndex = useMemo(() => Math.max(0, cities.length - 1), [cities.length])

  const result = useMemo(() => {
    if (!activeQuery) {
      return null
    }

    return findShortestArcOnBestTour(
      cities,
      bestRoute,
      activeQuery.fromCity,
      activeQuery.toCity,
    )
  }, [activeQuery, bestRoute, cities])

  useEffect(() => {
    onHighlightPath?.(result?.path ?? null)
  }, [onHighlightPath, result])

  const handleFindPath = () => {
    const normalizedFrom = clampIndex(fromCity, maxIndex)
    const normalizedTo = clampIndex(toCity, maxIndex)

    setFromCity(normalizedFrom)
    setToCity(normalizedTo)

    const nextResult = findShortestArcOnBestTour(cities, bestRoute, normalizedFrom, normalizedTo)

    setActiveQuery({
      fromCity: normalizedFrom,
      toCity: normalizedTo,
    })

    if (!nextResult) {
      onHighlightPath?.(null)
    }
  }

  const handleClearHighlight = () => {
    setActiveQuery(null)
    onHighlightPath?.(null)
  }

  const queryDisabled = cities.length < 2 || !bestRoute

  return (
    <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-3">
      <p className="text-sm font-semibold text-slate-800">City-to-City Shortest Path</p>
      <p className="mt-1 text-xs leading-relaxed text-slate-500">
        Tim duong ngan nhat tren best tour hien tai, vi du tu city 9 den city 40.
      </p>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <label className="text-xs text-slate-600">
          From city
          <input
            type="number"
            min={0}
            max={maxIndex}
            step={1}
            value={fromCity}
            onChange={(event) => setFromCity(Number(event.target.value))}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-800 outline-none ring-teal-500 focus:ring-2"
          />
        </label>

        <label className="text-xs text-slate-600">
          To city
          <input
            type="number"
            min={0}
            max={maxIndex}
            step={1}
            value={toCity}
            onChange={(event) => setToCity(Number(event.target.value))}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-800 outline-none ring-teal-500 focus:ring-2"
          />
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
          onClick={handleClearHighlight}
          disabled={!activeQuery}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:text-slate-400"
        >
          Clear Path
        </button>
      </div>

      {result ? (
        <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
          <p>
            Shortest path {result.fromCity} -&gt; {result.toCity}: {formatDistance(result.distance)}
          </p>
          <p className="mt-1 break-words text-[11px] text-emerald-800">
            Route: {result.path.join(' -> ')}
          </p>
        </div>
      ) : (
        <p className="mt-3 text-xs text-slate-500">
          {queryDisabled
            ? 'Can it nhat 2 city de truy van duong di.'
            : 'Nhap city bat dau/ket thuc roi bam Find Path.'}
        </p>
      )}
    </div>
  )
}
