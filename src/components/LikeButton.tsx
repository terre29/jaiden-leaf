import type { Likes } from '../hooks/useLikes'
import { pillClass, pillIdleClass } from './pillClass'

// The heart button. It only DRAWS the likes: loading and saving live in useLikes,
// so the top and bottom buttons share one state (tap one, both update).
export default function LikeButton({ likes }: { likes: Likes }) {
  const { count, liked, pops, toggle } = likes

  return (
    /*
      aria-pressed -> tells screen readers it's an on/off button, and whether it's on
      disabled     -> only until the count has loaded. NOT while saving: toggle() already ignores
                      clicks while busy, and disabling would flash the cursor and kick keyboard focus off.
    */
    <button
      type="button"
      onClick={toggle}
      disabled={count === null}
      aria-pressed={liked}
      aria-label={liked ? 'Unlike this post' : 'Like this post'}
      className={`${pillClass} ${liked ? 'border-leaf bg-leaf-soft text-leaf' : pillIdleClass}`}
    >
      {/*
        relative -> the burst ring (absolute) is placed on top of the heart, not somewhere else
        size-5   -> 1.25rem box for both
      */}
      <span className="relative size-5">
        {/*
          The burst ring: only drawn right after a like.
          inset-0 rounded-full border-2 -> a circle exactly the heart's size, which then grows and fades.
          motion-reduce:hidden -> with "Reduce Motion" on, skip it.
        */}
        {liked && pops > 0 && (
          <span
            key={`burst-${pops}`}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 animate-heart-burst rounded-full border-2 border-leaf motion-reduce:hidden"
          />
        )}

        {/*
          The heart: filled when liked, outline when not.
          fill-current -> fill with the text colour; fill-none -> just the outline.
          animate-heart-pop -> the pop, only right after a like (key restarts it on every like).
          group-active:scale-90 -> a little "press" while the button is held down.
        */}
        <svg
          key={`heart-${pops}`}
          viewBox="0 0 24 24"
          aria-hidden="true"
          className={[
            'size-5 transition-transform group-active:scale-90',
            liked ? 'fill-current' : 'fill-none',
            liked && pops > 0 ? 'animate-heart-pop motion-reduce:animate-none' : '',
          ].join(' ')}
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
        </svg>
      </span>
      {/* tabular-nums -> every digit is the same width, so the button doesn't wobble when 9 becomes 10 */}
      <span className="tabular-nums">{count ?? '–'}</span>
    </button>
  )
}
