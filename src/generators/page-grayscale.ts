import type {Theme} from '../definitions';
import {clamp} from '../utils/math';

export function getPageGrayscaleFilter(theme: Theme): string | null {
    const value = theme.pageGrayscale;
    return typeof value === 'number' && Number.isFinite(value) && value > 0 ?
        `grayscale(${clamp(value, 0, 100)}%)` : null;
}

// Apply only in the top document: its composited surface already contains
// iframe and shadow-root content. Filtering each frame would compound strength.
export function createPageGrayscaleStyle(theme: Theme, isTopFrame: boolean): string {
    const filter = getPageGrayscaleFilter(theme);
    if (!isTopFrame || !filter) {
        return '';
    }
    return [
        'html, :fullscreen {',
        `    filter: ${filter} !important;`,
        '}',
    ].join('\n');
}
