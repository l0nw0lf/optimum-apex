import { silhouettePath } from '../three/silhouette'
import type { BodyFamily } from '../data/cars'
/** Small side-view silhouette (same body data as the 3D model) tinted with the racer's paint. */
export function CarIcon({ family, color = '#d9d4ec', size = 44, title }: { family: BodyFamily; color?: string; size?: number; title?: string }) {
  return (
    <svg viewBox="0 0 100 40" width={size} height={size * 0.4} role="img" aria-label={title ?? family} style={{ display: 'block' }}>
      <path d={silhouettePath(family)} fill={color} fillRule="nonzero" stroke="rgba(0,0,0,.35)" strokeWidth="1.2" />
    </svg>
  )
}
