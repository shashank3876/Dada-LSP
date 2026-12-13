/**
 * Deterministic 32-bit signed integer lock key for Postgres pg_try_advisory_lock(int).
 */
export function jobIdToLockKey(jobId: string): number {
  const input = `dada-worker:${jobId}`;
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash | 0;
}

/**
 * Coordinates scheduled worker jobs across multiple replicas using PostgreSQL session advisory locks.
 * Falls back cleanly when prisma.$queryRaw is unavailable (e.g. unit test mocks).
 */
export async function withAdvisoryLock<T>(
  prisma: any,
  jobId: string,
  fn: () => Promise<T>,
): Promise<{ acquired: boolean; result?: T }> {
  if (typeof prisma?.$queryRaw !== 'function') {
    const result = await fn();
    return { acquired: true, result };
  }

  const lockKey = jobIdToLockKey(jobId);
  let locked = false;

  try {
    const rows = (await prisma.$queryRaw`SELECT pg_try_advisory_lock(${lockKey}) AS locked`) as Array<{
      locked: boolean;
    }>;
    locked = Boolean(rows?.[0]?.locked);
  } catch (err: any) {
    // SQLite or unsupported engine in dev: execute without advisory lock
    if (err?.message?.includes('pg_try_advisory_lock')) {
      const result = await fn();
      return { acquired: true, result };
    }
    throw err;
  }

  if (!locked) {
    return { acquired: false };
  }

  try {
    const result = await fn();
    return { acquired: true, result };
  } finally {
    await prisma.$queryRaw`SELECT pg_advisory_unlock(${lockKey})`.catch(() => {});
  }
}
