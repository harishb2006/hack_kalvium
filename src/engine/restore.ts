import { STYLE_ID, THEME_ATTR, WORLD_ATTR } from './apply';
import { UI_ATTR, clearMarks, clearRefs } from './marker';

/** Removes the theme only (attributes + style); marks and UI stay. */
export function removeTheme(doc: Document): void {
  doc.documentElement.removeAttribute(THEME_ATTR);
  doc.documentElement.removeAttribute(WORLD_ATTR);
  doc.getElementById(STYLE_ID)?.remove();
}

/** Removes everything REFORM ever adds to a page. */
export function restoreAll(doc: Document): void {
  removeTheme(doc);
  doc.querySelectorAll(`[${UI_ATTR}]`).forEach((el) => el.remove());
  clearMarks(doc);
  clearRefs(doc);
}
