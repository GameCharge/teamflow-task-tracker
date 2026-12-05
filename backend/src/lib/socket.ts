import type { Server as HttpServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import { env } from '../config/env';
import { verifySessionToken, type SessionPayload } from './jwt';
import { prisma } from './prisma';

const LEAD_PRESENCE_KEY = '__LEAD__';

let ioInstance: SocketIOServer | null = null;

// teamId -> Map<presenceKey ('__LEAD__' | memberId), activeSocketCount>
const teamPresence = new Map<string, Map<string, number>>();

function getPresenceKey(session: SessionPayload): string | null {
  if (session.role === 'LEAD') return LEAD_PRESENCE_KEY;
  return session.memberId ?? null;
}

export function getTeamOnlineStatus(teamId: string): {
  leadOnline: boolean;
  onlineMemberIds: Set<string>;
} {
  const map = teamPresence.get(teamId);
  const onlineMemberIds = new Set<string>();
  let leadOnline = false;
  if (map) {
    for (const [key, count] of map.entries()) {
      if (count <= 0) continue;
      if (key === LEAD_PRESENCE_KEY) {
        leadOnline = true;
      } else {
        onlineMemberIds.add(key);
      }
    }
  }
  return { leadOnline, onlineMemberIds };
}

function getOnlineKeys(teamId: string): string[] {
  const map = teamPresence.get(teamId);
  if (!map) return [];
  const keys: string[] = [];
  for (const [key, count] of map.entries()) {
    if (count > 0) keys.push(key);
  }
  return keys;
}

function persistLastSeen(teamId: string, presenceKey: string, at: Date): void {
  if (presenceKey === LEAD_PRESENCE_KEY) {
    prisma.team
      .update({ where: { id: teamId }, data: { leadLastSeenAt: at } })
      .catch(() => {});
  } else {
    prisma.member
      .update({ where: { id: presenceKey }, data: { lastSeenAt: at } })
      .catch(() => {});
  }
}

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
    const session = socket.data.session as SessionPayload | undefined;
    if (!session?.teamId) return;

    const { teamId } = session;
    socket.join(`team:${teamId}`);

    const presenceKey = getPresenceKey(session);
    if (!presenceKey) return;

    let map = teamPresence.get(teamId);
    if (!map) {
      map = new Map<string, number>();
      teamPresence.set(teamId, map);
    }

    const prevCount = map.get(presenceKey) ?? 0;
    map.set(presenceKey, prevCount + 1);

    const now = new Date();
    persistLastSeen(teamId, presenceKey, now);

    emitToTeam(teamId, 'presence:updated', {
      onlineKeys: getOnlineKeys(teamId),
      updatedKey: presenceKey,
      lastSeenAt: now.toISOString(),
    });

    socket.on('disconnect', () => {
      const currentMap = teamPresence.get(teamId);
      if (!currentMap) return;
      const count = (currentMap.get(presenceKey) ?? 1) - 1;
      if (count <= 0) {
        currentMap.delete(presenceKey);
      } else {
        currentMap.set(presenceKey, count);
      }
      if (currentMap.size === 0) {
        teamPresence.delete(teamId);
      }

      const disconnectedAt = new Date();
      if (count <= 0) {
        persistLastSeen(teamId, presenceKey, disconnectedAt);
      }

      emitToTeam(teamId, 'presence:updated', {
        onlineKeys: getOnlineKeys(teamId),
        updatedKey: presenceKey,
        lastSeenAt: disconnectedAt.toISOString(),
      });
    });
  });

  return ioInstance;
}

export function emitToTeam(teamId: string, event: string, payload: unknown): void {
  if (!ioInstance) return;
  ioInstance.to(`team:${teamId}`).emit(event, payload);
}
