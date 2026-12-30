/**
 * One image accessor for every view.
 * The API returns `images` (array) and `image` (first image); mock data and
 * order/cart lines may have only `image`. Always prefer the array.
 */
export const FALLBACK_IMAGE = '/images/headphone-1.png';

export function productImage(item) {
  if (!item) return FALLBACK_IMAGE;
  if (Array.isArray(item.images) && item.images.length) return item.images[0];
  return item.image || FALLBACK_IMAGE;
}
