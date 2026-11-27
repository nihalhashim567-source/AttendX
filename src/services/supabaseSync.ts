import {BunkPoll, ClassTemplate, UserProfile} from '../types/attendance';
import {findClassTemplateByCode} from '../data/classTemplates';

/**
 * Supabase-ready synchronization adapter.
 *
 * When VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are configured,
 * requests automatically sync against Supabase PostgREST tables:
 *   - user_profiles
 *   - class_templates
 *   - bunk_polls
 *
 * When not configured, the app runs seamlessly in offline-first LocalStorage mode
 * without requiring cloud credentials.
 */

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export function isSupabaseConfigured(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
}

function getHeaders(): HeadersInit {
  return {
    'Content-Type': 'application/json',
    apikey: SUPABASE_ANON_KEY ?? '',
    Authorization: `Bearer ${SUPABASE_ANON_KEY ?? ''}`,
  };
}

export async function fetchClassTemplate(classCode: string): Promise<ClassTemplate | null> {
  const normalized = classCode.trim().toUpperCase();

  // Try remote Supabase table if configured
  if (isSupabaseConfigured()) {
    try {
      const res = await fetch(
        `${SUPABASE_URL}/rest/v1/class_templates?class_code=eq.${encodeURIComponent(normalized)}&select=*`,
        {headers: getHeaders()}
      );
      if (res.ok) {
        const rows = (await res.json()) as ClassTemplate[];
        if (rows.length > 0) return rows[0];
      }
    } catch {
      // Fallback to built-in local templates
    }
  }

  return findClassTemplateByCode(normalized) ?? null;
}

export async function syncProfileToCloud(
  profile: UserProfile
): Promise<{synced: boolean; message: string}> {
  if (!isSupabaseConfigured()) {
    return {
      synced: false,
      message:
        'Saved locally on this device. Export a JSON backup anytime or connect Supabase for multi-device PIN sync.',
    };
  }

  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/user_profiles`, {
      method: 'POST',
      headers: {
        ...getHeaders(),
        Prefer: 'resolution=merge-duplicates',
      },
      body: JSON.stringify(profile),
    });

    if (!res.ok) {
      return {synced: false, message: 'Cloud sync failed. Local copy remains safely stored.'};
    }

    return {synced: true, message: `Synced to cloud under PIN ${profile.pin_code}.`};
  } catch {
    return {synced: false, message: 'Offline — changes saved locally.'};
  }
}

export async function recoverProfileByPin(
  pinCode: string
): Promise<{profile: UserProfile | null; message: string}> {
  const normalized = pinCode.trim().startsWith('#') ? pinCode.trim() : `#${pinCode.trim()}`;

  if (!isSupabaseConfigured()) {
    return {
      profile: null,
      message:
        'Cloud PIN recovery requires Supabase configuration. Use Import JSON Backup to restore data offline.',
    };
  }

  try {
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/user_profiles?pin_code=eq.${encodeURIComponent(normalized)}&select=*`,
      {headers: getHeaders()}
    );
    if (!res.ok) {
      return {profile: null, message: 'Could not reach cloud recovery service.'};
    }
    const rows = (await res.json()) as UserProfile[];
    if (rows.length === 0) {
      return {profile: null, message: `No cloud backup found for PIN ${normalized}.`};
    }
    return {profile: rows[0], message: `Recovered profile for PIN ${normalized}.`};
  } catch {
    return {profile: null, message: 'Network error while attempting PIN recovery.'};
  }
}

export async function saveBunkPollToCloud(poll: BunkPoll): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/bunk_polls`, {
      method: 'POST',
      headers: {
        ...getHeaders(),
        Prefer: 'resolution=merge-duplicates',
      },
      body: JSON.stringify(poll),
    });
    return res.ok;
  } catch {
    return false;
  }
}
