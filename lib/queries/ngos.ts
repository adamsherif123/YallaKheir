import { supabase } from '@/lib/supabase';
import type { NGO } from '@/lib/types';

type NgoRow = {
  id: string;
  name: string;
  name_en: string;
  registration_no: string;
  logo_url: string | null;
  verified: boolean;
};

const NGO_COLUMNS = 'id, name, name_en, registration_no, logo_url, verified';

function mapNgo(row: NgoRow): NGO {
  return {
    id: row.id,
    name: row.name,
    nameEn: row.name_en,
    registrationNo: row.registration_no,
    logoUrl: row.logo_url ?? '',
    verified: row.verified,
  };
}

export async function fetchNgoById(id: string): Promise<NGO | null> {
  const { data, error } = await supabase.from('ngos').select(NGO_COLUMNS).eq('id', id).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? mapNgo(data as unknown as NgoRow) : null;
}

// Batch lookup for screens that need to resolve several different
// attesting/administering NGOs at once (e.g. the zakat-eligible case
// list, where each case can name a different NGO) without one query per
// row.
export async function fetchNgosByIds(ids: string[]): Promise<Map<string, NGO>> {
  const uniqueIds = Array.from(new Set(ids));
  if (uniqueIds.length === 0) return new Map();
  const { data, error } = await supabase.from('ngos').select(NGO_COLUMNS).in('id', uniqueIds);
  if (error) throw new Error(error.message);
  return new Map((data as unknown as NgoRow[]).map((row) => [row.id, mapNgo(row)]));
}

// Session 10A — the full list, for the admin create-case form's
// administering-NGO / attesting-NGO pickers.
export async function fetchAllNgos(): Promise<NGO[]> {
  const { data, error } = await supabase.from('ngos').select(NGO_COLUMNS);
  if (error) throw new Error(error.message);
  return (data as unknown as NgoRow[]).map(mapNgo);
}
