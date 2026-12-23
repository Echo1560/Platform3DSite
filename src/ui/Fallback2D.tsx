import { sections } from '../content/sections'

/** Classic page with the same content, used without WebGL or with reduced motion. */
export function Fallback2D({ onTry3D }: { onTry3D?: () => void }) {
  return (
    <div className="flat">
      <header>
        <nav aria-label="Secciones">
          <ul>
            {sections.map((s) => (
              <li key={s.id}>
                <a href={`#${s.id}`}>{s.label}</a>
              </li>
            ))}
          </ul>
        </nav>
        {onTry3D && (
          <button type="button" onClick={onTry3D}>
            Ver versión 3D
          </button>
        )}
      </header>
      <main>
        {sections.map((s) => (
          <section key={s.id} id={s.id} style={{ borderColor: s.color }}>
            <h1>{s.title}</h1>
            {s.body.map((p, i) => (
              <p key={i}>{p}</p>
            ))}
            {s.links && (
              <ul>
                {s.links.map((l) => (
                  <li key={l.href}>
                    <a href={l.href} target="_blank" rel="noreferrer">
                      {l.label}
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </main>
    </div>
  )
}
