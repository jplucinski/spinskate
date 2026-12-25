const element = document.querySelector<HTMLCanvasElement>('#c');
const context = element?.getContext('2d');
if (!element || !context) throw new Error('This browser cannot draw on a canvas.');

export const canvas = element;
export const ctx = context;
