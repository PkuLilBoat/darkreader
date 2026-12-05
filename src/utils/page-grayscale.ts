import type {Theme, UserSettings, TabInfo} from '../definitions';
import {getPageGrayscaleFilter} from '../generators/page-grayscale';

import {isURLInList, isURLEnabled} from './url';

export function getThemeForURL(url: string, settings: UserSettings): Theme {
    const custom = settings.customThemes.find(({url: urls}) => isURLInList(url, urls));
    const preset = custom ? null : settings.presets.find(({urls}) => isURLInList(url, urls));
    return custom ? custom.theme : preset ? preset.theme : settings.theme;
}

export function isPageGrayscaleEnabled(url: string, settings: UserSettings, tab: Partial<TabInfo>, isAllowedFileSchemeAccess = true): boolean {
    return Boolean(getPageGrayscaleFilter(getThemeForURL(url, settings))) &&
        isURLEnabled(url, settings, {isProtected: tab.isProtected}, isAllowedFileSchemeAccess);
}
