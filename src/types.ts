export interface Point {
  x: number
  y: number
}

export interface Individual {
  chromosome: number[]
  distance: number
  fitness: number
}

export interface GAConfig {
  populationSize: number
  mutationRate: number
  crossoverRate: number
  tournamentSize: number
  elitismCount: number
}

export interface GAControlConfig {
  populationSize: number
  mutationRate: number
  crossoverRate: number
}

export interface GASnapshot {
  generation: number
  currentBest: Individual | null
  globalBest: Individual | null
  populationSize: number
}
