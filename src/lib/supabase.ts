import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const MEDIA_BUCKET = 'alnoor-media';

let cachedClient: SupabaseClient | null = null;
let cachedConfigKey = '';

function getSupabaseConfig(): { url: string; serviceRoleKey: string } {
  const url = (
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.SUPABASE_URL ||
    ''
  ).trim();
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  return { url, serviceRoleKey };
}

export function isSupabaseStorageConfigured(): boolean {
  const { url, serviceRoleKey } = getSupabaseConfig();
  return Boolean(url && serviceRoleKey);
}

function getSupabaseAdminClient(): SupabaseClient {
  const { url, serviceRoleKey } = getSupabaseConfig();
  if (!url || !serviceRoleKey) {
    throw new Error(
      'Supabase Storage is not configured (missing NEXT_PUBLIC_SUPABASE_URL/SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY).'
    );
  }
  const configKey = `${url}::${serviceRoleKey.slice(0, 12)}`;
  if (cachedClient && cachedConfigKey === configKey) {
    return cachedClient;
  }

  cachedClient = createClient(url, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
  cachedConfigKey = configKey;
  return cachedClient;
}

export async function uploadMediaToSupabase(
  buffer: Buffer,
  filename: string,
  contentType: string
): Promise<string> {
  const supabase = getSupabaseAdminClient();
  const safeName = filename.replace(/^\/+/, '').replace(/[^a-zA-Z0-9._-]/g, '_');
  const objectPath = `uploads/${safeName}`;

  const { error } = await supabase.storage
    .from(MEDIA_BUCKET)
    .upload(objectPath, buffer, {
      contentType,
      cacheControl: '31536000',
      upsert: true,
    });

  if (error) {
    throw new Error(`Supabase Storage upload failed: ${error.message}`);
  }

  const { data } = supabase.storage.from(MEDIA_BUCKET).getPublicUrl(objectPath);
  if (!data?.publicUrl) {
    throw new Error('Failed to generate public URL for uploaded media.');
  }

  return data.publicUrl;
}
