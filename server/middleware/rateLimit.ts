import type { NextFunction, Response } from 'express';
import type { AuthenticatedRequest } from './auth.ts';

interface Bucket {
  timestamps: number[];
}

const buckets = new Map<string, Bucket>();

export function createRateLimiter(options: { windowMs: number; maxRequests: number; label: string }) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    const key = `${options.label}:${req.user?.id || req.ip || 'anon'}`;
    const now = Date.now();
    const cutoff = now - options.windowMs;

    const bucket = buckets.get(key) || { timestamps: [] };
    bucket.timestamps = bucket.timestamps.filter((t) => t > cutoff);

    if (bucket.timestamps.length >= options.maxRequests) {
      const retryAfterSec = Math.ceil((bucket.timestamps[0] + options.windowMs - now) / 1000);
      res.setHeader('Retry-After', String(Math.max(1, retryAfterSec)));
      res.status(429).json({
        error: `Rate limit reached for ${options.label}. Please wait ${Math.max(1, retryAfterSec)}s before retrying.`,
      });
      return;
    }

    bucket.timestamps.push(now);
    buckets.set(key, bucket);
    next();
  };
}
