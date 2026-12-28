import type { MapDefinition, TileSource } from './types'

const TILES = 'https://uploads.dzbot.de/map-tiles'

function tiles(path: string, size: number) {
  return { url: `${TILES}/${path}/{type}/{z}/{x}/{y}.webp`, size, maxZoom: 8, types: ['sat', 'top'] }
}

export const MAPS: readonly MapDefinition[] = [
  { id: 'nasdara', name: 'Nasdara', mission: 'dayzOffline.nasdara', tiles: tiles('nasdara/dzbot-1.30-5', 16384), worldSize: 16384, center: [8192, 8192] },
  { id: 'chernarus', name: 'Chernarus', mission: 'dayzOffline.chernarusplus', tiles: tiles('chernarusplus/dzbot-1.29-6', 15926.73), worldSize: 15360, center: [7600, 7700] },
  { id: 'livonia', name: 'Livonia', mission: 'dayzOffline.enoch', tiles: tiles('enoch/dzbot-1.29-5', 12800), worldSize: 12800, center: [6400, 6400] },
  { id: 'sakhal', name: 'Sakhal', mission: 'dayzOffline.sakhal', tiles: tiles('sakhal/dzbot-1.29-5', 15360), worldSize: 15360, center: [7680, 7680] },
]

export function findMap(id: string): MapDefinition | undefined {
  return MAPS.find((map) => map.id === id || map.mission === id)
}

/** Edge length in metres of the terrain a source shows; its tiles may cover a blank rim beyond it. */
export function terrainSize(source: Pick<TileSource, 'url' | 'size' | 'terrain'>): number {
  return Math.min(source.size, source.terrain ?? MAPS.find((map) => map.tiles.url === source.url)?.worldSize ?? source.size)
}

/** The CSS `clip-path` that hides the rim north and east of the terrain. */
export function rimClip(rim: number): string {
  // one pixel more: scaled tiles blend the terrain's edge with the rim
  const inset = rim > 0 ? Math.ceil(rim) + 1 : 0
  return inset ? `inset(${inset}px ${inset}px 0 0)` : ''
}

export function tileUrl(template: string, type: string, z: number, x: number, y: number): string {
  return template.replace('{type}', type).replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y))
}
