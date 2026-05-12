import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://example.supabase.co';
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || 'dummy_key'; // Admin key, not exposed to client

export const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey);
