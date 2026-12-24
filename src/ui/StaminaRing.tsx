import { useGame } from '../game/store'

const R = 18
const C = 2 * Math.PI * R

/** HUD ring showing stamina; only rendered when STAMINA_ENABLED is on. */
export function StaminaRing() {
  const stamina = useGame((s) => s.stamina)
  return (
    <svg className="stamina" width="48" height="48" viewBox="0 0 48 48" role="img" aria-label={`Stamina ${Math.round(stamina * 100)}%`}>
      <circle cx="24" cy="24" r={R} fill="none" stroke="rgba(31,36,48,.25)" strokeWidth="5" />
      <circle
        cx="24"
        cy="24"
        r={R}
        fill="none"
        stroke={stamina < 0.25 ? '#e5484d' : '#46c36b'}
        strokeWidth="5"
        strokeLinecap="round"
        strokeDasharray={C}
        strokeDashoffset={C * (1 - stamina)}
        transform="rotate(-90 24 24)"
      />
    </svg>
  )
}
