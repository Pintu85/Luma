/**
 * Makes the glass highlight glide from the old choice to the new one in every filter,
 * tab strip and choice group, the way the sidebar pill does.
 *
 * The highlight is the ::before layer of the selected item (see liquid-glass.css). When one
 * item loses a selected class and another in the same group gains it, the new item's layer
 * starts at the old item's position and moves home. Groups need no code of their own:
 * using one of the classes below is enough.
 */
const SELECTED = ['glass-drop', 'chip-active', 'glass-option-on'];

const has = (classes: string, name: string) => ` ${classes} `.includes(` ${name} `);

function selectedClass(classes: string): string | undefined {
  return SELECTED.find((name) => has(classes, name));
}

/** Items count as one group when they share a parent, or a grandparent (e.g. buttons inside list items). */
function sameGroup(a: Element, b: Element): boolean {
  return a.parentElement === b.parentElement || a.parentElement?.parentElement === b.parentElement?.parentElement;
}

function slide(from: Element, to: Element): void {
  const a = from.getBoundingClientRect();
  const b = to.getBoundingClientRect();
  if (!a.width || !b.width) return;
  const style = getComputedStyle(document.documentElement);
  const duration = parseFloat(style.getPropertyValue('--lg-slide')) || 700;
  const easing = style.getPropertyValue('--lg-slide-ease').trim() || 'ease-out';
  to.animate(
    [{ inset: `${a.top - b.top}px ${b.right - a.right}px ${b.bottom - a.bottom}px ${a.left - b.left}px` }, {}],
    { duration, easing, pseudoElement: '::before' },
  );
}

/** Starts watching the page. Returns a function that stops it. */
export function startSlidingSelection(): () => void {
  if (typeof MutationObserver === 'undefined' || typeof Element.prototype.animate !== 'function') return () => undefined;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  const observer = new MutationObserver((records) => {
    if (reducedMotion.matches) return;
    // Keep the first old value per element: that is its state before this update.
    const before = new Map<Element, string>();
    for (const record of records) {
      const element = record.target as Element;
      if (!before.has(element)) before.set(element, record.oldValue ?? '');
    }
    const lost: Array<[Element, string]> = [];
    const gained: Array<[Element, string]> = [];
    before.forEach((old, element) => {
      const now = element.getAttribute('class') ?? '';
      const was = selectedClass(old);
      const is = selectedClass(now);
      if (was && !is) lost.push([element, was]);
      if (is && !was) gained.push([element, is]);
    });
    for (const [to, name] of gained) {
      // Exactly one item handed over its selection; multi-select groups never match.
      const from = lost.filter(([element, was]) => was === name && sameGroup(element, to));
      if (from.length === 1) slide(from[0][0], to);
    }
  });

  observer.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'], attributeOldValue: true });
  return () => observer.disconnect();
}
