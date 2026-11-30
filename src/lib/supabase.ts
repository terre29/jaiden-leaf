import { createClient } from '@supabase/supabase-js'

// The connection to our Supabase database, shared by the whole site.
// The values come from .env.local (locally) or netlify.toml (live site).
// import.meta.env -> Vite's way of reading them. Only names starting with VITE_ are allowed in,
// so a secret variable can never end up in the browser by accident.
const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

// The publishable key is public on purpose: the RLS rules in supabase/schema.sql protect the data.
// If the variables are missing, `supabase` is null and the like button / comments simply don't show,
// instead of crashing the whole page.
export const supabase = url && key ? createClient(url, key) : null
