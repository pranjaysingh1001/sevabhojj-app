import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { db } from '../../database/db';
import type { UserRecord, UserRole } from '../../database/schema';

const JWT_SECRET = process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex');

export interface AuthPayload {
  userId: string;
  role: UserRole;
}

export interface AuthedRequest extends Request {
  auth?: AuthPayload;
}

export function signUserToken(user: UserRecord): string {
  return jwt.sign({ userId: user.id, role: user.role } satisfies AuthPayload, JWT_SECRET, {
    expiresIn: '12h',
  });
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Please register or sign in to perform this action.' });
    return;
  }

  const token = header.slice(7).trim();
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as AuthPayload;
    const user = db.findUserById(decoded.userId);
    if (!user) {
      res.status(401).json({ error: 'Account session no longer exists. Please sign in again.' });
      return;
    }
    req.auth = { userId: user.id, role: user.role };
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired session token.' });
  }
}

export function requireRole(...roles: UserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.auth || !roles.includes(req.auth.role)) {
      res.status(403).json({ error: 'This action requires a different SevaBhojj role.' });
      return;
    }
    next();
  };
}
