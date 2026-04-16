import type { GAConfig, GASnapshot, Individual, Point } from './types'

const DEFAULT_CONFIG: GAConfig = {
  populationSize: 120,
  mutationRate: 0.08,
  crossoverRate: 0.9,
  tournamentSize: 5,
  elitismCount: 2,
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export class GAEngine {
  private cities: Point[] = []
  private population: Individual[] = []
  private generation = 0
  private globalBest: Individual | null = null
  private config: GAConfig = { ...DEFAULT_CONFIG }

  setCities(cities: Point[]): void {
    this.cities = cities.map((city) => ({ ...city }))
    this.population = []
    this.generation = 0
    this.globalBest = null
  }

  updateConfig(partial: Partial<GAConfig>): void {
    this.config = {
      ...this.config,
      ...partial,
    }

    this.config.populationSize = Math.max(4, Math.round(this.config.populationSize))
    this.config.mutationRate = clamp(this.config.mutationRate, 0, 1)
    this.config.crossoverRate = clamp(this.config.crossoverRate, 0, 1)
    this.config.tournamentSize = clamp(
      Math.round(this.config.tournamentSize),
      2,
      this.config.populationSize,
    )
    this.config.elitismCount = clamp(
      Math.round(this.config.elitismCount),
      1,
      Math.max(1, this.config.populationSize - 1),
    )
  }

  initialize(cities: Point[]): GASnapshot {
    this.setCities(cities)

    if (this.cities.length >= 2) {
      this.createInitialPopulation()
    }

    return this.getSnapshot()
  }

  reset(): GASnapshot {
    this.population = []
    this.generation = 0
    this.globalBest = null

    if (this.cities.length >= 2) {
      this.createInitialPopulation()
    }

    return this.getSnapshot()
  }

  step(): GASnapshot {
    if (this.cities.length < 2) {
      return this.getSnapshot()
    }

    if (this.population.length === 0) {
      this.createInitialPopulation()
      return this.getSnapshot()
    }

    const sorted = this.getSortedPopulation()
    const nextPopulation: Individual[] = []

    for (let i = 0; i < this.config.elitismCount; i += 1) {
      nextPopulation.push(this.cloneIndividual(sorted[i]))
    }

    while (nextPopulation.length < this.config.populationSize) {
      const parentA = this.tournamentSelect()
      const parentB = this.tournamentSelect()

      const childChromosome =
        Math.random() < this.config.crossoverRate
          ? this.orderedCrossover(parentA.chromosome, parentB.chromosome)
          : [...parentA.chromosome]

      if (Math.random() < this.config.mutationRate) {
        this.swapMutation(childChromosome)
      }

      nextPopulation.push(this.evaluateChromosome(childChromosome))
    }

    this.population = nextPopulation
    this.generation += 1
    this.updateGlobalBest()

    return this.getSnapshot()
  }

  getSnapshot(): GASnapshot {
    const sorted = this.getSortedPopulation()

    return {
      generation: this.generation,
      currentBest: sorted.length > 0 ? this.cloneIndividual(sorted[0]) : null,
      globalBest: this.globalBest ? this.cloneIndividual(this.globalBest) : null,
      populationSize: this.population.length,
    }
  }

  getCities(): Point[] {
    return this.cities.map((city) => ({ ...city }))
  }

  getConfig(): GAConfig {
    return { ...this.config }
  }

  private createInitialPopulation(): void {
    const baseChromosome = this.cities.map((_, index) => index)
    const seededPopulation: Individual[] = []

    for (let i = 0; i < this.config.populationSize; i += 1) {
      const chromosome = this.shuffle(baseChromosome)
      seededPopulation.push(this.evaluateChromosome(chromosome))
    }

    this.population = seededPopulation
    this.generation = 0
    this.updateGlobalBest()
  }

  private getSortedPopulation(): Individual[] {
    return [...this.population].sort((a, b) => a.distance - b.distance)
  }

  private updateGlobalBest(): void {
    const currentBest = this.getSortedPopulation()[0]

    if (!currentBest) {
      this.globalBest = null
      return
    }

    if (!this.globalBest || currentBest.distance < this.globalBest.distance) {
      this.globalBest = this.cloneIndividual(currentBest)
    }
  }

  private tournamentSelect(): Individual {
    let best = this.population[this.randomInt(0, this.population.length - 1)]

    for (let i = 1; i < this.config.tournamentSize; i += 1) {
      const candidate = this.population[this.randomInt(0, this.population.length - 1)]

      if (candidate.distance < best.distance) {
        best = candidate
      }
    }

    return best
  }

  private orderedCrossover(parentA: number[], parentB: number[]): number[] {
    const size = parentA.length
    const child = new Array<number>(size).fill(-1)

    let start = this.randomInt(0, size - 1)
    let end = this.randomInt(0, size - 1)

    if (start > end) {
      ;[start, end] = [end, start]
    }

    const usedGenes = new Set<number>()

    for (let i = start; i <= end; i += 1) {
      child[i] = parentA[i]
      usedGenes.add(parentA[i])
    }

    let insertionIndex = (end + 1) % size

    for (let offset = 0; offset < size; offset += 1) {
      const gene = parentB[(end + 1 + offset) % size]

      if (usedGenes.has(gene)) {
        continue
      }

      child[insertionIndex] = gene
      insertionIndex = (insertionIndex + 1) % size
    }

    return child
  }

  private swapMutation(chromosome: number[]): void {
    if (chromosome.length < 2) {
      return
    }

    const firstIndex = this.randomInt(0, chromosome.length - 1)
    let secondIndex = this.randomInt(0, chromosome.length - 1)

    while (secondIndex === firstIndex) {
      secondIndex = this.randomInt(0, chromosome.length - 1)
    }

    ;[chromosome[firstIndex], chromosome[secondIndex]] = [
      chromosome[secondIndex],
      chromosome[firstIndex],
    ]
  }

  private evaluateChromosome(chromosome: number[]): Individual {
    const distance = this.totalTourDistance(chromosome)

    return {
      chromosome: [...chromosome],
      distance,
      fitness: 1 / (distance + Number.EPSILON),
    }
  }

  private totalTourDistance(chromosome: number[]): number {
    let total = 0

    for (let i = 0; i < chromosome.length; i += 1) {
      const currentCity = this.cities[chromosome[i]]
      const nextCity = this.cities[chromosome[(i + 1) % chromosome.length]]
      total += this.euclideanDistance(currentCity, nextCity)
    }

    return total
  }

  private euclideanDistance(a: Point, b: Point): number {
    return Math.hypot(b.x - a.x, b.y - a.y)
  }

  private shuffle(values: number[]): number[] {
    const shuffled = [...values]

    for (let i = shuffled.length - 1; i > 0; i -= 1) {
      const swapIndex = this.randomInt(0, i)
      ;[shuffled[i], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[i]]
    }

    return shuffled
  }

  private randomInt(min: number, max: number): number {
    return Math.floor(Math.random() * (max - min + 1)) + min
  }

  private cloneIndividual(individual: Individual): Individual {
    return {
      chromosome: [...individual.chromosome],
      distance: individual.distance,
      fitness: individual.fitness,
    }
  }
}
