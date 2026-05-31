export type AppShellUser = {
  id: string;
  email: string | null;
  avatarUrl: string | null;
  avatarInitial: string;
};

export type AppShellPrimaryOrganization = {
  id: string;
  name: string;
};

export type AppShellSession = {
  user: AppShellUser | null;
  primaryOrganization: AppShellPrimaryOrganization | null;
};

export function readAvatarUrl(value: unknown): string | null {
  if ((typeof value !== 'object') || (value === null) || Array.isArray(value)) {
    return null;
  }

  const obj = value as Record<string, unknown>;
  const candidates = ['avatar_url', 'avatarUrl', 'picture', 'photo_url', 'profile_image', 'avatar'];
  const found = candidates
    .map((key) => obj[key])
    .find((entry) => (typeof entry === 'string') && (entry.trim().length > 0));

  return (typeof found === 'string') ? found.trim() : null;
}

export function readAvatarInitial(email: string | null, userId: string): string {
  const source = `${email ?? ''}`.trim() || userId.trim();
  if (source.length === 0) {
    return 'U';
  }

  const local = source.split('@')[0] ?? source;
  const cleaned = local.replace(/[^a-zA-Z0-9]/g, '');
  return (cleaned[0] ?? source[0] ?? 'U').toUpperCase();
}
