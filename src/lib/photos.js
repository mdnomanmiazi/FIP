import { supabase } from './supabase';

export async function compressImage(file, max = 1600, quality = 0.8) {
  if (!file.type.startsWith('image/')) return file;
  try {
    const bmp = await createImageBitmap(file);
    const r = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * r); c.height = Math.round(bmp.height * r);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', quality));
    return blob || file;
  } catch { return file; }
}

export async function uploadPhoto(file, uid) {
  const blob = await compressImage(file);
  const path = `${uid}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
  const { error } = await supabase.storage.from('shop-photos').upload(path, blob, { contentType: 'image/jpeg' });
  if (error) throw error;
  return path;
}

const cache = new Map();
export async function signedUrl(path) {
  const hit = cache.get(path);
  if (hit && hit.exp > Date.now()) return hit.url;
  const { data } = await supabase.storage.from('shop-photos').createSignedUrl(path, 3600);
  if (data?.signedUrl) cache.set(path, { url: data.signedUrl, exp: Date.now() + 50 * 60 * 1000 });
  return data?.signedUrl || '';
}
