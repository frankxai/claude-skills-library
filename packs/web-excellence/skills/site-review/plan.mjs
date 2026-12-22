// Pure: findings -> ordered plan. Measured and read findings share one order.

export const FORMULA = 'First by whether it stops a visitor from acting (stops them, slows or worries them, neither), then what makes them doubt the offer before what is harder to read or operate, then by severity, then by pages and screen widths affected, smaller fixes first.';

// 3: stops a visitor from acting. 2: slows them or makes them doubt. 1: the rest.
const STOPS = {
  'dead-control': 3, 'covered-control': 3, 'dead-link': 3, 'invisible-content': 3, overflow: 3, 'axe-meta-viewport': 2,
  'cut-layer': 3, 'broken-result': 3, 'dead-media': 3, 'form-silent': 3, 'form-wiped': 2, 'mouse-only': 2,
  contrast: 2, 'text-overlap': 3, 'broken-image': 2, 'placeholder-text': 2, 'field-label': 2, 'focus-visible': 2,
  'clipped-text': 2, 'small-text': 2, 'tall-header': 2, lcp: 2, cls: 2, 'unsized-image': 2, 'script-error': 2,
  'axe-button-name': 2, 'axe-link-name': 2, 'axe-link-in-text-block': 2, 'input-font': 2,
};
// Slows people down without making them doubt the offer, so it comes after what does.
const COMFORT = /^(axe-|contrast$|mouse-only$|focus-visible$|small-text$|tall-header$|lcp$|cls$|unsized-image$|script-error$|input-font$|clipped-text$)/;
const EFFORT = { S: 0, M: 2, L: 4 };

export const stops = (f) => f.stops ?? STOPS[f.id] ?? 1;

export function priority(f) {
  return stops(f) * 100 - (stops(f) === 2 && COMFORT.test(f.id) ? 40 : 0) + f.severity * 10 + Math.min(f.pages.length, 5) + f.viewports.length - EFFORT[f.effort] - (f.basis === 'heuristic' ? 1 : 0);
}

export function makePlan(findings) {
  const ordered = findings
    .map((f) => ({ ...f, stops: stops(f), priority: priority(f) }))
    .sort((a, b) => b.priority - a.priority || (a.order ?? 0) - (b.order ?? 0) || b.count - a.count || a.id.localeCompare(b.id));
  return { formula: FORMULA, first: ordered.slice(0, 3).map((f) => f.id), findings: ordered };
}
