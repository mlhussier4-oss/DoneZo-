/** Public address of a business photo (logo or portfolio). Safe to use in the browser. */
export function publicMediaUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/business-media/${path}`;
}
