const flakes = Array.from({ length: 30 }, (_, i) => ({
  left: `${(i * 37) % 100}%`,
  size: `${0.5 + ((i * 7) % 5) * 0.18}rem`,
  duration: `${6 + ((i * 11) % 7)}s`,
  delay: `-${(i * 13) % 12}s`,
}))

export function Snow() {
  return (
    <div className="snow" aria-hidden="true">
      {flakes.map((flake, i) => (
        <span
          key={i}
          style={{
            left: flake.left,
            fontSize: flake.size,
            animationDuration: flake.duration,
            animationDelay: flake.delay,
          }}
        >
          ❄
        </span>
      ))}
    </div>
  )
}
