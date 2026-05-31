import 'server-only';

export function getLocalAuthSessionSecret(): string {
  const secret =
    process.env.LOCAL_AUTH_SECRET?.trim() ||
    process.env.INTERNAL_WORKER_SECRET?.trim() ||
    '';
  if (secret.length >= 16) {
    return secret;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'LOCAL_AUTH_SECRET (or INTERNAL_WORKER_SECRET) must be set to at least 16 characters when DATA_PROVIDER=local in production.',
    );
  }
  return 'syntherelabs-local-dev-insecure-secret';
}
