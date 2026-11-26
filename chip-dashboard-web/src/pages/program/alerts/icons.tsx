/** Trend arrow used on alert cards (Medusa has no trending-line icon). */
export function ArrowTrendingIcon({ up }: { up: boolean }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      {up ? (
        <>
          <path d="M2 11.5 6.5 7l2.5 2.5L14 4.5" />
          <path d="M10.5 4.5H14V8" />
        </>
      ) : (
        <>
          <path d="M2 4.5 6.5 9l2.5-2.5L14 11.5" />
          <path d="M10.5 11.5H14V8" />
        </>
      )}
    </svg>
  )
}
