/** The element has to be in index.html; a missing one is a mistake, not a state to handle. */
export function $<E extends HTMLElement = HTMLElement>(selector: string): E {
  const element = document.querySelector<E>(selector);
  if (!element) throw new Error(`Missing element: ${selector}`);
  return element;
}

export const $$ = <E extends HTMLElement = HTMLElement>(selector: string) => [
  ...document.querySelectorAll<E>(selector),
];

export const show = (element: HTMLElement, visible: boolean) => element.toggleAttribute('hidden', !visible);

export const formatScore = (n: number) => n.toLocaleString('en');
