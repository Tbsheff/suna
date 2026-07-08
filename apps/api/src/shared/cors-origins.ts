export function parseOriginList(value: string): string[] {
  return value
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

export function uniqueOriginList(origins: string[]): string[] {
  return [...new Set(origins)];
}
