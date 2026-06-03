import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

const SUPABASE_URL = 'https://eienxpbalnesryzwwakl.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVpZW54cGJhbG5lc3J5end3YWtsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzk5OTc4MTksImV4cCI6MjA5NTU3MzgxOX0.YZ3aVm_Ct2W-QE0mjQEfN1ABTOrb9_Yjh-MPRKeS4cw';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
