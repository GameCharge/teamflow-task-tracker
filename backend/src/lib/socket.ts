import type { Server as HttpServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import { env } from '../config/env';
import { verifySessionToken } from './jwt';

let ioInstance: SocketIOServer | null = null;

export function initSocket(server: HttpServer): SocketIOServer {
  ioInstance = new SocketIOServer(server, {
    cors: {
      origin: env.corsOrigin === '*' ? true : env.corsOrigin.split(',').map((o) => o.trim()),
      credentials: true,
    },
  });

  ioInstance.use((socket, next) => {
    const token =
      typeof socket.handshake.auth?.token === 'string'
        ? socket.handshake.auth.token
        : undefined;

    if (!token) {
      return next(new Error('Требуется авторизация'));
    }

    try {
      const session = verifySessionToken(token);
      socket.data.session = session;
      return next();
    } catch {
      return next(new Error('Недействительный токен сессии'));
    }
  });

  ioInstance.on('connection', (socket) => {
    const session = socket.data.session as { teamId: string } | undefined;
    if (session?.teamId) {
      socket.join(`team:${session.teamId}`);
    }
  });

  return ioInstance;
}

export function emitToTeam(teamId: string, event: string, payload: unknown): void {
  if (!ioInstance) return;
  ioInstance.to(`team:${teamId}`).emit(event, payload);
}
