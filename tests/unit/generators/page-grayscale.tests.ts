import {DEFAULT_THEME, DEFAULT_SETTINGS} from '../../../src/defaults';
import {cssFilterStyleSheetTemplate} from '../../../src/generators/css-filter';
import {createPageGrayscaleStyle, getPageGrayscaleFilter} from '../../../src/generators/page-grayscale';
import {createSVGFilterStylesheet} from '../../../src/generators/svg-filter';
import {indexSitesFixesConfig} from '../../../src/generators/utils/parse';
import {validateTheme} from '../../../src/utils/validation';
import {getThemeForURL, isPageGrayscaleEnabled} from '../../../src/utils/page-grayscale';

test('Native dark detection and dark-site lists do not disable whole-page grayscale', () => {
    const settings = {...DEFAULT_SETTINGS, theme: {...DEFAULT_THEME, pageGrayscale: 100}};
    expect(isPageGrayscaleEnabled('https://example.com', settings, {isInDarkList: true, isDarkThemeDetected: true})).toBe(true);
    expect(isPageGrayscaleEnabled('https://example.com', {...settings, disabledFor: ['example.com']}, {})).toBe(false);
    expect(isPageGrayscaleEnabled('https://example.com', {...settings, enabledByDefault: false}, {})).toBe(false);
    expect(isPageGrayscaleEnabled('https://example.com', {...settings, enabledByDefault: false, enabledFor: ['example.com']}, {})).toBe(true);
});

test('Grayscale retains protected-page, PDF and local-file access restrictions', () => {
    const settings = {...DEFAULT_SETTINGS, theme: {...DEFAULT_THEME, pageGrayscale: 100}, enableForPDF: false};
    expect(isPageGrayscaleEnabled('https://example.com', settings, {isProtected: true})).toBe(false);
    expect(isPageGrayscaleEnabled('https://example.com/test.pdf', settings, {})).toBe(false);
    expect(isPageGrayscaleEnabled('file:///test.html', settings, {}, false)).toBe(false);
});

test('Per-site themes and presets determine whether grayscale remains active on dark pages', () => {
    const customTheme = {...DEFAULT_THEME, pageGrayscale: 0};
    const settings = {...DEFAULT_SETTINGS, theme: {...DEFAULT_THEME, pageGrayscale: 100}, customThemes: [{url: ['example.com'], theme: customTheme, builtIn: false}]};
    expect(getThemeForURL('https://example.com', settings)).toBe(customTheme);
    expect(isPageGrayscaleEnabled('https://example.com', settings, {isDarkThemeDetected: true})).toBe(false);
    const preset = {...DEFAULT_THEME, pageGrayscale: 50};
    expect(getThemeForURL('https://example.com', {...settings, customThemes: [], presets: [{id: 'test', name: 'Test', urls: ['example.com'], theme: preset}]})).toBe(preset);
});

test('Whole-page grayscale accepts legacy settings and validates its independent range', () => {
    expect(getPageGrayscaleFilter({...DEFAULT_THEME, pageGrayscale: undefined!})).toBeNull();
    for (const value of [0, 50, 100]) {
        const theme = {...DEFAULT_THEME, pageGrayscale: value};
        expect(validateTheme(theme).errors).toEqual([]);
        expect(theme.pageGrayscale).toBe(value);
        expect(theme.grayscale).toBe(0);
    }
    for (const value of [-1, 101, NaN, Infinity]) {
        const theme = {...DEFAULT_THEME, pageGrayscale: value};
        expect(validateTheme(theme).errors.length).toBeGreaterThan(0);
        expect(theme.pageGrayscale).toBe(0);
    }
});

test('SVG mode uses the CSS compositing path for whole-page grayscale without moving fixed elements', () => {
    const fixes = '*\n\nINVERT\nimg';
    const css = createSVGFilterStylesheet({...DEFAULT_THEME, pageGrayscale: 100}, 'https://example.com', true, fixes, indexSitesFixesConfig(fixes));
    expect(css).toContain('html {\n  -webkit-filter: invert(100%) hue-rotate(180deg) grayscale(100%)');
    expect(css).not.toContain('body {');
    expect(css).not.toContain('url(#dark-reader-filter)');
});

test('Whole-page grayscale is removed at zero and never compounds in child frames', () => {
    expect(createPageGrayscaleStyle(DEFAULT_THEME, true)).toBe('');
    expect(createPageGrayscaleStyle({...DEFAULT_THEME, pageGrayscale: 50}, false)).toBe('');
    const style = createPageGrayscaleStyle({...DEFAULT_THEME, pageGrayscale: 100}, true);
    expect(style).toContain('html, :fullscreen');
    expect(style).toContain('grayscale(100%)');
});

test('CSS and SVG filter templates append grayscale after sepia and preserve reversal filters', () => {
    const fixes = '*\n\nINVERT\nimg';
    const index = indexSitesFixesConfig(fixes);
    for (const rootFilter of ['sepia(55%)', 'url(#dark-reader-filter)']) {
        const theme = {...DEFAULT_THEME, pageGrayscale: 100};
        const css = cssFilterStyleSheetTemplate('html', rootFilter, 'invert(100%)', theme, 'https://example.com', true, fixes, index);
        expect(css).toContain(`${rootFilter} grayscale(100%)`);
        expect(css).toContain('img {\n  -webkit-filter: invert(100%) !important;');
        expect(css).toContain(':fullscreen {\n  -webkit-filter: grayscale(100%) !important;');
        const childCSS = cssFilterStyleSheetTemplate('html', rootFilter, 'invert(100%)', theme, 'https://example.com', false, fixes, index);
        expect(childCSS).not.toContain('grayscale(');
    }
});
