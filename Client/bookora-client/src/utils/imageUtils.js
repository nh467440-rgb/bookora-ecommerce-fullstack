// Image resolution utility for Bookora

const CATEGORY_FALLBACK_MAP = {
  'shonen': 'https://images.unsplash.com/photo-1578632767115-351597cf2477?w=150&auto=format&fit=crop&q=80',
  'shoujo': 'https://images.unsplash.com/photo-1534447677768-be436bb09401?w=150&auto=format&fit=crop&q=80',
  'webtoon': 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=150&auto=format&fit=crop&q=80',
  'manga': 'https://images.unsplash.com/photo-1607604276583-eef5d076aa5f?w=150&auto=format&fit=crop&q=80',
  'light novel': 'https://images.unsplash.com/photo-1512820790803-83ca734da794?w=150&auto=format&fit=crop&q=80',
  'trinh thám': 'https://images.unsplash.com/photo-1476275466078-4007374efbbe?w=150&auto=format&fit=crop&q=80',
  'tiểu thuyết': 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=150&auto=format&fit=crop&q=80'
};

export const DEFAULT_CATEGORY_IMG = 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=150&auto=format&fit=crop&q=80';

export function getCategoryImageUrl(imagePath, categoryName = '') {
  const rawPath = (imagePath || '').trim();
  const lowerPath = rawPath.toLowerCase();
  const lowerName = (categoryName || '').toLowerCase();

  // If valid external URL or data URI, return as-is
  if (
    lowerPath.startsWith('http://') ||
    lowerPath.startsWith('https://') ||
    lowerPath.startsWith('data:') ||
    lowerPath.startsWith('blob:')
  ) {
    return rawPath;
  }

  // If server upload path
  if (lowerPath.startsWith('/uploads/')) {
    return rawPath;
  }

  // Check matching keywords in path or name for sample/mock files (e.g. shonen.jpg, webtoon.jpg, shoujo.jpg)
  for (const [key, url] of Object.entries(CATEGORY_FALLBACK_MAP)) {
    if (lowerPath.includes(key) || lowerName.includes(key)) {
      return url;
    }
  }

  // If not empty but just relative file name without leading slash (likely dead seed reference)
  if (rawPath && !rawPath.startsWith('/')) {
    return DEFAULT_CATEGORY_IMG;
  }

  return rawPath || DEFAULT_CATEGORY_IMG;
}
