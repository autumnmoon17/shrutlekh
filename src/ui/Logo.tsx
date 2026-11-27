/** Wordmark: a sound wave that becomes a written line. */
export function Logo({ size = 28 }: { size?: number }) {
  return (
    <span className="logo" aria-label="Shrutlekh">
      <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
        <rect width="32" height="32" rx="8" fill="var(--accent)" />
        <path
          d="M5 16h3l2-6 3 12 3-9 2 5h9"
          fill="none"
          stroke="var(--accent-ink)"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span className="logo-text">
        <b>Shrutlekh</b>
        <span lang="hi">श्रुतलेख</span>
      </span>
    </span>
  );
}
