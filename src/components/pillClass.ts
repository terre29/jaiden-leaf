// The rounded "pill" look shared by the like button and the comment count link,
// so they always match ("extract repeated patterns").
//   group                -> children can react to the pill's hover/active state (group-active:...)
//   cursor-pointer       -> the "hand" cursor (Tailwind v4 leaves buttons on the normal arrow)
//   focus-visible:       -> keyboard focus ring (only for Tab, not after a mouse click)
//   disabled:            -> while the count is still loading: faded, normal cursor
// Colours are added by each component (they depend on liked / not liked).
export const pillClass =
  'group inline-flex cursor-pointer items-center gap-2 rounded-full border px-4 py-2 text-sm transition-colors ' +
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-leaf ' +
  'disabled:cursor-default disabled:opacity-50'

// The colours of a pill that isn't "on"
export const pillIdleClass = 'border-line text-muted hover:border-leaf hover:text-leaf'
