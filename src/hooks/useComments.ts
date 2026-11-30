import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

// A post's APPROVED comments (RLS hides the rest, see supabase/schema.sql), oldest first.
// A hook for the same reason as useLikes: the post page loads them ONCE, then shows
// the count at the top and the full list at the bottom.

export type Comment = {
  id: string
  name: string
  body: string
  created_at: string
}

export function useComments(slug: string) {
  // null = still loading
  const [comments, setComments] = useState<Comment[] | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)

  useEffect(() => {
    if (!supabase) return
    let ignore = false

    supabase
      .from('comments')
      .select('id, name, body, created_at')
      .eq('post_slug', slug)
      .order('created_at', { ascending: true })
      .then(({ data, error }) => {
        if (ignore) return
        if (error) {
          console.error('Could not load comments', error)
          setLoadFailed(true)
        }
        setComments(data ?? [])
      })

    return () => {
      ignore = true
    }
  }, [slug])

  return { comments, loadFailed }
}
