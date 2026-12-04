import type { Request, Response, NextFunction } from 'express';
import { verifySessionToken, type SessionPayload } from '../lib/jwt';

export interface AuthenticatedRequest extends Request {
  user?: SessionPayload;
}

export class AppError extends Error {
  statusCode: number;
  code?: string;

  constructor(message: string, statusCode = 400, code?: string) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function authenticate(req: AuthenticatedRequest, _res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next(new AppError('Требуется авторизация', 401, 'UNAUTHORIZED'));
  }

  const token = authHeader.slice(7).trim();
  try {
    req.user = verifySessionToken(token);
    next();
  } catch {
    next(new AppError('Сессия истекла или недействительна. Войдите снова.', 401, 'INVALID_TOKEN'));
  }
}

export function requireTeamLead(req: AuthenticatedRequest, _res: Response, next: NextFunction): void {
  if (!req.user) {
    return next(new AppError('Требуется авторизация', 401, 'UNAUTHORIZED'));
  }
  if (req.user.role !== 'LEAD') {
    return next(new AppError('Действие доступно только тимлиду команды', 403, 'FORBIDDEN'));
  }
  next();
}

export function enforceTeamParam(req: AuthenticatedRequest, _res: Response, next: NextFunction): void {
  const teamId = req.params.teamId;
  if (!req.user) {
    return next(new AppError('Требуется авторизация', 401, 'UNAUTHORIZED'));
  }
  if (!teamId || req.user.teamId !== teamId) {
    return next(new AppError('Нет доступа к данным другой команды', 403, 'TEAM_ISOLATION_VIOLATION'));
  }
  next();
}
