/** @typedef {{top:number, bottom:number, height:number}} Rect */

/** @param {{mobile:boolean, height:number, preview:number, nav:number, enlarged:boolean}} layout */
export function workspaceProjection({ mobile, height, preview, nav, enlarged }) {
  const sticky = mobile && height >= 500 && preview + nav <= height * .64;
  return { unpinned: mobile && !sticky, canvasTabIndex: mobile && !enlarged ? -1 : 0 };
}

/**
 * Keep the label visible when space allows. The keyboard and pinned panels
 * can reduce the usable viewport below the height of the whole field.
 * @param {number} top @param {number} bottom @param {Rect} input @param {Rect} [group]
 */
export function revealDelta(top, bottom, input, group) {
  const available = bottom - top;
  if (available < input.height) return 0;
  const rect = group && group.height <= available ? group : input;
  return rect.top < top ? Math.floor(rect.top - top)
    : rect.bottom > bottom ? Math.ceil(rect.bottom - bottom) : 0;
}
