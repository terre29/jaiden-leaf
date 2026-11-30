import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

// A post's likes: the count, whether THIS browser liked it, and a toggle.
// It's a hook (not inside LikeButton) so the post page can call it ONCE and hand the result
// to BOTH like buttons (top and bottom). They then always show the same thing.
// Like an @Observable view model in SwiftUI, shared by two views.

// "Did this browser already like the post?" is remembered in localStorage.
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

export type Likes = ReturnType<typeof useLikes>

export function useLikes(slug: string) {
  // null = still loading
  const [count, setCount] = useState<number | null>(null)
  // useState(() => ...) -> only read localStorage once, on the first render
  const [liked, setLiked] = useState(() => readLiked(slug))
  const [busy, setBusy] = useState(false) // true while a click is being saved
  // Goes up by 1 on every like. LikeButton uses it as a React key:
  // a NEW key = a brand-new element = the pop animation plays again.
  // It stays 0 on page load, so an already-liked heart doesn't pop every time you open the post.
  const [pops, setPops] = useState(0)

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

  async function toggle() {
    if (!supabase || busy || count === null) return
    const nextLiked = !liked
    const delta = nextLiked ? 1 : -1

    // "Optimistic update": change the screen IMMEDIATELY, so the click feels instant,
    // then save in the background. If saving fails, put everything back.
    setBusy(true)
    setLiked(nextLiked)
    setCount(count + delta)
    if (nextLiked) setPops(pops + 1) // only LIKING pops, un-liking stays calm

    // rpc = call the like_post function from schema.sql. It's the only way to change a count.
    const { data, error } = await supabase.rpc('like_post', { slug, delta })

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

  return { count, liked, pops, toggle }
}
