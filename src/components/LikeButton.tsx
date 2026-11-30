import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

// "Did THIS browser already like the post?" is remembered in localStorage.
// try/catch: some browsers block localStorage (e.g. private mode); then we just assume "not liked".
const storageKey = (slug: string) => `liked:${slug}`

function readLiked(slug: string) {
  try {
    return localStorage.getItem(storageKey(slug)) === '1'
  } catch {
    return false
  }
}

function saveLiked(slug: string, liked: boolean) {
  try {
    if (liked) localStorage.setItem(storageKey(slug), '1')
    else localStorage.removeItem(storageKey(slug))
  } catch {
    // Not saved: the like still counts, it just won't be remembered after a reload.
  }
}

export default function LikeButton({ slug }: { slug: string }) {
  // null = still loading the count
  const [count, setCount] = useState<number | null>(null)
  // useState(() => ...) -> only read localStorage once, on the first render
  const [liked, setLiked] = useState(() => readLiked(slug))
  const [busy, setBusy] = useState(false) // true while a click is being saved
  // Counts how many times the visitor liked (in this visit). Used as a React key below:
  // a NEW key = a brand-new element = the CSS animation plays again from the start.
  // It stays 0 on page load, so an already-liked heart doesn't pop every time you open the post.
  const [pops, setPops] = useState(0)

  // Load the current count when the button appears.
  useEffect(() => {
    if (!supabase) return
    // If the visitor leaves before the answer arrives, ignore it.
    let ignore = false

    supabase
      .from('likes')
      .select('count')
      .eq('post_slug', slug)
      .maybeSingle() // 0 or 1 row. No row yet = nobody liked it = 0.
      .then(({ data, error }) => {
        if (ignore) return
        if (error) console.error('Could not load likes', error)
        setCount(data?.count ?? 0)
      })

    return () => {
      ignore = true
    }
  }, [slug])

  // No Supabase settings (e.g. env variables missing)? Show nothing rather than a broken button.
  if (!supabase) return null
  const db = supabase

  async function toggle() {
    if (busy || count === null) return
    const nextLiked = !liked
    const delta = nextLiked ? 1 : -1

    // "Optimistic update": change the screen IMMEDIATELY, so the click feels instant,
    // then save in the background. If saving fails, put everything back.
    setBusy(true)
    setLiked(nextLiked)
    setCount(count + delta)
    if (nextLiked) setPops(pops + 1) // only LIKING pops, un-liking stays calm

    // rpc = call the like_post function from schema.sql. It's the only way to change a count.
    const { data, error } = await db.rpc('like_post', { slug, delta })

    if (error) {
      console.error('Could not save like', error)
      setLiked(liked)
      setCount(count)
    } else {
      saveLiked(slug, nextLiked)
      setCount(data) // the real number from the database (others may have liked meanwhile)
    }
    setBusy(false)
  }

  return (
    /*
      aria-pressed -> tells screen readers it's an on/off button, and whether it's on
      group        -> lets the heart react when the BUTTON is hovered (group-hover:)
      disabled:    -> styles while loading/saving
    */
    <button
      type="button"
      onClick={toggle}
      // Disabled only until the count has loaded. NOT while saving: toggle() already ignores
      // clicks while busy, and disabling would flash the cursor and kick keyboard focus off the button.
      disabled={count === null}
      aria-pressed={liked}
      aria-label={liked ? 'Unlike this post' : 'Like this post'}
      className={[
        // cursor-pointer -> the "hand" cursor (Tailwind v4 leaves buttons on the normal arrow)
        'group inline-flex cursor-pointer items-center gap-2 rounded-full border px-4 py-2 text-sm transition-colors',
        // Keyboard focus ring (focus-visible = only for Tab, not after a mouse click)
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-leaf',
        // Only while the count is still loading: faded, normal arrow cursor
        'disabled:cursor-default disabled:opacity-50',
        liked
          ? 'border-leaf bg-leaf-soft text-leaf'
          : 'border-line text-muted hover:border-leaf hover:text-leaf',
      ].join(' ')}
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
