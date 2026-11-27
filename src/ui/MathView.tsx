import katex from 'katex';
import { useMemo } from 'react';

/** Renders LaTeX with KaTeX (bundled, so it works offline). Falls back to the plain display text. */
export function MathView({ latex, fallback }: { latex: string; fallback: string }) {
  const html = useMemo(() => {
    try {
      return katex.renderToString(latex, { throwOnError: false, output: 'html' });
    } catch {
      return null;
    }
  }, [latex]);
  if (!html) return <span className="math-fallback">{fallback}</span>;
  return <span className="math" aria-label={fallback} dangerouslySetInnerHTML={{ __html: html }} />;
}
