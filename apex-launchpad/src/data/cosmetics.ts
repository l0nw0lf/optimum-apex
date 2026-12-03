// Cosmetic catalog. Everything here is COSMETIC: it never changes stats (enforced by tests).
export type CosCat = 'paint' | 'finish' | 'wheel' | 'rim' | 'spoiler' | 'decal' | 'livery' | 'kit' | 'conversion'
export interface Item { id: string; name: string; price: number; level?: number; /** not for sale: earned through the Championship or collectibles */ exclusive?: string; color?: string; families?: string[]; desc?: string }

export const PAINTS: Item[] = [
  { id: '#d9d4ec', name: 'Lavender White', price: 0, color: '#d9d4ec' },
  { id: '#e2322d', name: 'Signal Red', price: 0, color: '#e2322d' },
  { id: '#2f6cf0', name: 'Cobalt Blue', price: 0, color: '#2f6cf0' },
  { id: '#f2c21a', name: 'Solar Yellow', price: 0, color: '#f2c21a' },
  { id: '#2fb56a', name: 'Apex Green', price: 150, color: '#2fb56a' },
  { id: '#ff7a1a', name: 'Burnt Orange', price: 150, color: '#ff7a1a' },
  { id: '#8b4df0', name: 'Ultra Violet', price: 200, color: '#8b4df0' },
  { id: '#17c3c9', name: 'Lagoon Teal', price: 200, color: '#17c3c9' },
  { id: '#ee5aa6', name: 'Hot Pink', price: 250, color: '#ee5aa6' },
  { id: '#1c1d2b', name: 'Midnight', price: 250, color: '#1c1d2b' },
  { id: '#9aa3b5', name: 'Gunmetal', price: 300, color: '#9aa3b5' },
  { id: '#c9a24b', name: 'Champagne Gold', price: 1500, color: '#c9a24b' },
  { id: '#c9ced6', name: 'Optimum Silver', price: 0, color: '#c9ced6', exclusive: 'Reach 100 Championship points in a season' },
]
export const ACCENTS: Item[] = PAINTS.map(p => ({ ...p, price: 0, exclusive: undefined }))
export const FINISHES: Item[] = [
  { id: 'matte', name: 'Matte', price: 0 }, { id: 'gloss', name: 'Gloss', price: 0 }, { id: 'metallic', name: 'Metallic', price: 400 },
]
export const WHEELS: Item[] = [
  { id: 'stock', name: 'Stock', price: 0 }, { id: 'five', name: 'Five-Spoke', price: 300 }, { id: 'mesh', name: 'Mesh', price: 450 },
  { id: 'turbo', name: 'Turbofan', price: 600 }, { id: 'split', name: 'Split Disc', price: 750 }, { id: 'rally', name: 'Rally Steel', price: 500 },
  { id: 'gold', name: 'Gold Star', price: 2000, desc: 'Premium look, no stat change' },
]
export const RIMS: Item[] = [
  { id: '#1d1f30', name: 'Graphite', price: 0, color: '#1d1f30' }, { id: '#e8eaf2', name: 'Silver', price: 0, color: '#e8eaf2' },
  { id: '#ffcf3a', name: 'Gold', price: 100, color: '#ffcf3a' }, { id: '#ff5a2a', name: 'Flame', price: 100, color: '#ff5a2a' },
  { id: '#3ad0ff', name: 'Ice', price: 100, color: '#3ad0ff' },
]
export const SPOILERS: Item[] = [
  { id: 'stock', name: 'Stock', price: 0 }, { id: 'none', name: 'Delete', price: 0 }, { id: 'lip', name: 'Lip', price: 250 },
  { id: 'duck', name: 'Ducktail', price: 350 }, { id: 'wing', name: 'Street Wing', price: 500 }, { id: 'tall', name: 'Tall Wing', price: 700 },
  { id: 'gt', name: 'GT Wing', price: 900, level: 3 },
]
export const DECALS: Item[] = [
  { id: 'none', name: 'None', price: 0 }, { id: 'stripe', name: 'Center Stripe', price: 200 }, { id: 'dual', name: 'Dual Stripes', price: 250 },
  { id: 'num7', name: 'Race No. 07', price: 250 }, { id: 'checker', name: 'Checker Band', price: 300 }, { id: 'arrow', name: 'Arrow Flash', price: 350 },
  { id: 'optimum', name: 'Optimum Mark', price: 0, exclusive: 'Combine 3 coded blocks from fragments' },
  { id: 'laurel', name: 'Season Laurel', price: 0, exclusive: 'Reach 250 Championship points in a season' },
]
export const LIVERIES: Item[] = [
  { id: 'none', name: 'Plain', price: 0 }, { id: 'split', name: 'Split Tone', price: 600 }, { id: 'hex', name: 'Hex Grid', price: 800 },
  { id: 'chevron', name: 'Chevron Rush', price: 900, level: 2 }, { id: 'sunset', name: 'Sunset Fade', price: 2500 },
  { id: 'circuit', name: 'Optimum Circuit', price: 0, exclusive: 'Reach 500 Championship points in a season' },
]
export const KITS: Item[] = [
  { id: 'stock', name: 'Stock', price: 0, desc: 'Factory body' },
  { id: 'sport', name: 'Sport Kit', price: 900, desc: 'Front lip, side skirts, rear diffuser' },
  { id: 'street', name: 'Street Kit', price: 1100, desc: 'Bigger bumpers and hood vents' },
  { id: 'track', name: 'Track Kit', price: 1400, level: 3, desc: 'Canards, skirts and a rear splitter' },
]
export const CONVERSIONS: Item[] = [
  { id: 'none', name: 'Original Body', price: 0, desc: 'Keeps the original silhouette' },
  { id: 'wide', name: 'Widebody', price: 2600, level: 4, desc: 'Wider stance and fender flares. Changes the silhouette. Cosmetic only.' },
  { id: 'riser', name: 'High-Rider', price: 2400, level: 4, desc: 'Raised ride height and bigger tires. Changes the silhouette. Cosmetic only.' },
  { id: 'hardtop', name: 'Hardtop', price: 2200, level: 4, families: ['roadster'], desc: 'Adds a fixed roof to the roadster. Changes the silhouette. Cosmetic only.' },
]
export const CATALOG: Record<CosCat, Item[]> = { paint: PAINTS, finish: FINISHES, wheel: WHEELS, rim: RIMS, spoiler: SPOILERS, decal: DECALS, livery: LIVERIES, kit: KITS, conversion: CONVERSIONS }
export const ACCENT_CATALOG = ACCENTS
