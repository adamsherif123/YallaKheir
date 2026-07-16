import { supabase } from '@/lib/supabase';

// Session 10B. The bucket is PUBLIC-READ (so <Image> can render an object
// URL with no auth round-trip) but ADMIN-WRITE-ONLY — the RLS policies on
// storage.objects gate every upload behind is_admin(), the same helper
// that gates case writes. A non-admin calling uploadCaseImage() gets
// rejected by Postgres, not by the app choosing not to show a button.
// See supabase/migrations/20260713052956_optional_ngo_and_case_images_storage.sql.
const CASE_IMAGES_BUCKET = 'case-images';

function extensionFor(uri: string, mimeType: string | undefined): string {
  const fromMime = mimeType?.split('/')[1];
  if (fromMime) return fromMime.toLowerCase();
  const fromUri = uri.split('.').pop()?.toLowerCase();
  // Guard against a "extension" that's really a whole path/query fragment.
  if (fromUri && fromUri.length <= 5 && /^[a-z0-9]+$/.test(fromUri)) return fromUri;
  return 'jpg';
}

/**
 * Uploads one local image (an expo-image-picker asset uri) to the
 * case-images bucket and returns its public URL, ready to store in a
 * case's `gallery` text[].
 *
 * Throws on failure — the caller (the create-case form) surfaces the
 * message and refuses to create a case rather than writing a broken URL
 * into the gallery.
 */
export async function uploadCaseImage(localUri: string, mimeType?: string): Promise<string> {
  // The documented React Native path for getting bytes out of a local
  // file:// uri: fetch it and take an ArrayBuffer. Deliberately NOT
  // passing the uri (or a Blob) straight to supabase-js — on RN, Blob
  // support is partial and uploading one silently produces a 0-byte
  // object, which is far worse than a loud failure because the case gets
  // created pointing at an image that will never render.
  const response = await fetch(localUri);
  if (!response.ok) {
    throw new Error(`Could not read the selected image (${response.status}).`);
  }
  const bytes = await response.arrayBuffer();
  if (bytes.byteLength === 0) {
    throw new Error('The selected image is empty.');
  }

  const extension = extensionFor(localUri, mimeType);
  const contentType = mimeType ?? `image/${extension === 'jpg' ? 'jpeg' : extension}`;
  // Random path, not the device's filename: two admins (or two picks of
  // the same photo) must never collide, and a device filename can carry
  // characters Storage would reject.
  const path = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${extension}`;

  const { error } = await supabase.storage.from(CASE_IMAGES_BUCKET).upload(path, bytes, {
    contentType,
    upsert: false,
  });
  if (error) throw new Error(error.message);

  const { data } = supabase.storage.from(CASE_IMAGES_BUCKET).getPublicUrl(path);
  return data.publicUrl;
}
