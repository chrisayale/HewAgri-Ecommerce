import { baseUrl } from "@/constants";

/**
 * Resolves an image URL by checking if it's already a full URL.
 * If the image path starts with http://, https://, or data:, return it as-is.
 * Otherwise, prepend the baseUrl (backend API URL) to the relative path.
 *
 * @param imagePath - The image path from the backend (can be relative or absolute URL)
 * @returns The resolved image URL
 */
export const resolveImageUrl = (imagePath: string | undefined | null): string => {
  if (!imagePath) {
    return '';
  }

  // Trim whitespace and ensure it's a string
  const path = String(imagePath).trim();

  // If already a full URL (http://, https://, or data:), return as-is
  // Use case-insensitive check for protocol to handle edge cases
  const lowerPath = path.toLowerCase();
  if (lowerPath.startsWith('http://') || lowerPath.startsWith('https://') || lowerPath.startsWith('data:')) {
    return path;
  }

  // Otherwise prepend the baseUrl
  // Ensure baseUrl doesn't have trailing slash to avoid double slashes
  const normalizedBaseUrl = baseUrl?.replace(/\/$/, '') || '';
  return normalizedBaseUrl ? `${normalizedBaseUrl}/${path}` : path;
};

/**
 * Resolves an avatar URL with a fallback to default avatar.
 * @param avatarPath - The avatar path from the backend
 * @returns The resolved avatar URL
 */
export const resolveAvatarUrl = (avatarPath: string | undefined | null): string => {
  if (!avatarPath) {
    return '/assets/as_avatar/defaultavatar.png';
  }

  // Trim whitespace and ensure it's a string
  const path = String(avatarPath).trim();

  // If already a full URL (http://, https://, or data:), return as-is
  const lowerPath = path.toLowerCase();
  if (lowerPath.startsWith('http://') || lowerPath.startsWith('https://') || lowerPath.startsWith('data:')) {
    return path;
  }

  // Otherwise prepend the baseUrl
  const normalizedBaseUrl = baseUrl?.replace(/\/$/, '') || '';
  return normalizedBaseUrl ? `${normalizedBaseUrl}/${path}` : path;
};