const flakes = Array.from({ length: 30 }, (_, i) => ({
  left: `${(i * 37) % 100}%`,
  size: `${0.5 + ((i * 7) % 5) * 0.18}rem`,
  duration: `${6 + ((i * 11) % 7)}s`,
  delay: `-${(i * 13) % 12}s`,
}))

export function Snow() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 text-white motion-reduce:hidden"
    >
      {flakes.map((flake, i) => (
        <span
          key={i}
          className="absolute -top-6 opacity-50"
          style={{
            left: flake.left,
            fontSize: flake.size,
            animation: `fall ${flake.duration} linear ${flake.delay} infinite`,
          }}
        >
          ❄
        </span>
      ))}
    </div>
  )
}
