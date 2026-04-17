import { useEffect, useMemo, useRef } from 'react'
import type { Point } from './types'

interface CanvasDisplayProps {
  width?: number
  height?: number
  cities: Point[]
  route: number[] | null
  highlightPath?: number[] | null
  onAddCity?: (point: Point) => void
}

function setupContext(
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
): CanvasRenderingContext2D | null {
  const ratio = window.devicePixelRatio || 1
  const scaledWidth = Math.floor(width * ratio)
  const scaledHeight = Math.floor(height * ratio)

  if (canvas.width !== scaledWidth || canvas.height !== scaledHeight) {
    canvas.width = scaledWidth
    canvas.height = scaledHeight
    canvas.style.width = `${width}px`
    canvas.style.height = `${height}px`
  }

  const context = canvas.getContext('2d')

  if (!context) {
    return null
  }

  context.setTransform(ratio, 0, 0, ratio, 0, 0)
  return context
}

function drawGrid(context: CanvasRenderingContext2D, width: number, height: number): void {
  context.save()
  context.strokeStyle = 'rgba(15, 23, 42, 0.08)'
  context.lineWidth = 1

  const step = 40

  for (let x = 0; x <= width; x += step) {
    context.beginPath()
    context.moveTo(x, 0)
    context.lineTo(x, height)
    context.stroke()
  }

  for (let y = 0; y <= height; y += step) {
    context.beginPath()
    context.moveTo(0, y)
    context.lineTo(width, y)
    context.stroke()
  }

  context.restore()
}

function drawRoute(
  context: CanvasRenderingContext2D,
  cities: Point[],
  route: number[],
  color: string,
  alpha: number,
  lineWidth: number,
): void {
  if (route.length === 0) {
    return
  }

  context.save()
  context.strokeStyle = color
  context.globalAlpha = alpha
  context.lineWidth = lineWidth
  context.lineJoin = 'round'
  context.lineCap = 'round'

  const start = cities[route[0]]
  context.beginPath()
  context.moveTo(start.x, start.y)

  for (let i = 1; i < route.length; i += 1) {
    const city = cities[route[i]]
    context.lineTo(city.x, city.y)
  }

  context.lineTo(start.x, start.y)
  context.stroke()
  context.restore()
}

function drawCities(context: CanvasRenderingContext2D, cities: Point[]): void {
  cities.forEach((city, index) => {
    context.save()
    context.fillStyle = '#f97316'
    context.shadowColor = 'rgba(249, 115, 22, 0.35)'
    context.shadowBlur = 10
    context.beginPath()
    context.arc(city.x, city.y, 6, 0, Math.PI * 2)
    context.fill()
    context.restore()

    context.save()
    context.fillStyle = '#0f172a'
    context.font = '600 12px ui-sans-serif, system-ui, sans-serif'
    context.fillText(String(index), city.x + 9, city.y - 9)
    context.restore()
  })
}

function drawHighlightedPath(
  context: CanvasRenderingContext2D,
  cities: Point[],
  highlightPath: number[],
): void {
  if (highlightPath.length < 2) {
    return
  }

  const startCity = cities[highlightPath[0]]
  const endCity = cities[highlightPath[highlightPath.length - 1]]

  if (!startCity || !endCity) {
    return
  }

  context.save()
  context.strokeStyle = '#dc2626'
  context.lineWidth = 5
  context.lineJoin = 'round'
  context.lineCap = 'round'
  context.setLineDash([10, 6])
  context.beginPath()
  context.moveTo(startCity.x, startCity.y)

  for (let i = 1; i < highlightPath.length; i += 1) {
    const city = cities[highlightPath[i]]

    if (!city) {
      context.restore()
      return
    }

    context.lineTo(city.x, city.y)
  }

  context.stroke()
  context.setLineDash([])

  context.fillStyle = '#ef4444'
  context.beginPath()
  context.arc(startCity.x, startCity.y, 8, 0, Math.PI * 2)
  context.fill()

  context.fillStyle = '#b91c1c'
  context.beginPath()
  context.arc(endCity.x, endCity.y, 8, 0, Math.PI * 2)
  context.fill()
  context.restore()
}

export default function CanvasDisplay({
  width = 800,
  height = 600,
  cities,
  route,
  highlightPath,
  onAddCity,
}: CanvasDisplayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const previousRouteRef = useRef<number[] | null>(null)
  const animationFrameRef = useRef<number | null>(null)

  const routeSignature = useMemo(() => {
    if (!route) {
      return 'none'
    }

    return route.join('-')
  }, [route])

  const highlightSignature = useMemo(() => {
    if (!highlightPath || highlightPath.length === 0) {
      return 'none'
    }

    return highlightPath.join('-')
  }, [highlightPath])

  useEffect(() => {
    const canvas = canvasRef.current

    if (!canvas) {
      return
    }

    const context = setupContext(canvas, width, height)

    if (!context) {
      return
    }

    const nextRoute = route ? [...route] : null
    const prevRoute = nextRoute ? previousRouteRef.current : null

    if (!nextRoute) {
      previousRouteRef.current = null
    }

    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current)
      animationFrameRef.current = null
    }

    const animationDuration = 350
    const startTime = performance.now()

    const render = (progress: number) => {
      const gradient = context.createLinearGradient(0, 0, width, height)
      gradient.addColorStop(0, '#fffdf4')
      gradient.addColorStop(1, '#f1f5ff')

      context.clearRect(0, 0, width, height)
      context.fillStyle = gradient
      context.fillRect(0, 0, width, height)

      drawGrid(context, width, height)

      if (prevRoute && prevRoute.length > 1 && progress < 1) {
        drawRoute(context, cities, prevRoute, '#1d4ed8', 1 - progress, 2)
      }

      if (nextRoute && nextRoute.length > 1) {
        drawRoute(
          context,
          cities,
          nextRoute,
          '#0f766e',
          prevRoute ? Math.max(progress, 0.25) : 1,
          3,
        )
      }

      if (highlightPath && highlightPath.length > 1) {
        drawHighlightedPath(context, cities, highlightPath)
      }

      drawCities(context, cities)
    }

    const animate = (timestamp: number) => {
      const progress = Math.min((timestamp - startTime) / animationDuration, 1)
      render(progress)

      if (progress < 1) {
        animationFrameRef.current = requestAnimationFrame(animate)
      } else {
        previousRouteRef.current = nextRoute
      }
    }

    animationFrameRef.current = requestAnimationFrame(animate)

    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current)
        animationFrameRef.current = null
      }
    }
  }, [cities, height, highlightPath, highlightSignature, route, routeSignature, width])

  const handleCanvasClick = (event: React.MouseEvent<HTMLCanvasElement>) => {
    if (!onAddCity) {
      return
    }

    const rect = event.currentTarget.getBoundingClientRect()
    const x = ((event.clientX - rect.left) / rect.width) * width
    const y = ((event.clientY - rect.top) / rect.height) * height

    onAddCity({
      x: Math.max(0, Math.min(width, x)),
      y: Math.max(0, Math.min(height, y)),
    })
  }

  return (
    <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_20px_70px_-30px_rgba(15,23,42,0.45)]">
      <canvas
        ref={canvasRef}
        width={width}
        height={height}
        onClick={handleCanvasClick}
        className="block w-full cursor-crosshair"
        aria-label="TSP canvas"
      />
      <div className="pointer-events-none absolute bottom-3 left-3 rounded-lg bg-white/85 px-3 py-1 text-xs font-medium text-slate-700 backdrop-blur-sm">
        Click vao canvas de them thanh pho
      </div>
    </div>
  )
}
