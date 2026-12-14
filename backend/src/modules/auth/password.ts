import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { AppError } from '../../lib/app-error.ts';

const N = 131072;
const R = 8;
const P = 1;
let running = 0;

async function derive(password: string, salt: string): Promise<Buffer> {
  if (running >= 2)
    throw new AppError(503, 'AUTH_BUSY', 'Sign-in is busy. Please try again shortly.');
  running += 1;
  try {
    return await new Promise<Buffer>((resolve, reject) => {
      scrypt(password, salt, 64, { N, r: R, p: P, maxmem: 160 * 1024 * 1024 }, (error, result) =>
        error ? reject(error) : resolve(result),
      );
    });
  } finally {
    running -= 1;
  }
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(32).toString('hex');
  const hash = await derive(password, salt);
  return `scrypt$${N}$${R}$${P}$${salt}$${hash.toString('hex')}`;
}

export async function verifyPassword(password: string, encoded: string | null): Promise<boolean> {
  const parts = encoded?.split('$');
  const valid =
    parts?.length === 6 &&
    parts[0] === 'scrypt' &&
    parts[1] === String(N) &&
    parts[2] === String(R) &&
    parts[3] === String(P) &&
    /^[a-f0-9]{64}$/.test(parts[4] ?? '') &&
    /^[a-f0-9]{128}$/.test(parts[5] ?? '');
  const hash = await derive(password, valid ? parts[4]! : '0'.repeat(64));
  const expected = Buffer.from(valid ? parts[5]! : '0'.repeat(128), 'hex');
  return timingSafeEqual(hash, expected) && Boolean(valid);
}
