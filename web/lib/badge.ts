// The SVG behind /badge/<id>.svg, a shields-style "DYOR grade | B 64/100" badge.

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
// Close enough for 11px Verdana-ish text in a badge; widths only need to look right.
const textWidth = (s: string) => Math.ceil([...s].reduce((w, ch) => w + (/[A-Z0-9]/.test(ch) ? 7.2 : /[il.,:'| ]/.test(ch) ? 3.6 : 6.2), 0));

export function badgeSvg(label: string, value: string, color: string): string {
  const lw = textWidth(label) + 16;
  const vw = textWidth(value) + 16;
  const w = lw + vw;
  const title = `${label}: ${value}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="20" role="img" aria-label="${esc(title)}">
<title>${esc(title)}</title>
<linearGradient id="s" x2="0" y2="100%"><stop offset="0" stop-color="#bbb" stop-opacity=".1"/><stop offset="1" stop-opacity=".1"/></linearGradient>
<clipPath id="r"><rect width="${w}" height="20" rx="3" fill="#fff"/></clipPath>
<g clip-path="url(#r)"><rect width="${lw}" height="20" fill="#0e1f2f"/><rect x="${lw}" width="${vw}" height="20" fill="${color}"/><rect width="${w}" height="20" fill="url(#s)"/></g>
<g fill="#fff" text-anchor="middle" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" font-size="11">
<text x="${lw / 2}" y="14" fill="#c9a31d">${esc(label)}</text>
<text x="${lw + vw / 2}" y="14">${esc(value)}</text>
</g></svg>`;
}
