import jwt from 'jsonwebtoken';
import { env } from '../config/env';

export type UserRole = 'LEAD' | 'MEMBER';

export interface SessionPayload {
  type: 'session';
  teamId: string;
  role: UserRole;
  memberId?: string;
  memberName?: string;
}

export interface TaskUnlockPayload {
  type: 'task_unlock';
  taskId: string;
  teamId: string;
}

export function signSessionToken(payload: Omit<SessionPayload, 'type'>): string {
  return jwt.sign({ ...payload, type: 'session' }, env.jwtSecret, {
    expiresIn: '7d',
  });
}

export function verifySessionToken(token: string): SessionPayload {
  const decoded = jwt.verify(token, env.jwtSecret) as SessionPayload;
  if (!decoded || decoded.type !== 'session' || !decoded.teamId || !decoded.role) {
    throw new Error('Invalid session token');
  }
  return decoded;
}

export function signTaskUnlockToken(taskId: string, teamId: string): string {
  const payload: TaskUnlockPayload = {
    type: 'task_unlock',
    taskId,
    teamId,
  };
  return jwt.sign(payload, env.jwtSecret, {
    expiresIn: '12h',
  });
}

export function verifyTaskUnlockToken(token: string, expectedTaskId: string, expectedTeamId: string): boolean {
  try {
    const decoded = jwt.verify(token, env.jwtSecret) as TaskUnlockPayload;
    return (
      decoded.type === 'task_unlock' &&
      decoded.taskId === expectedTaskId &&
      decoded.teamId === expectedTeamId
    );
  } catch {
    return false;
  }
}
