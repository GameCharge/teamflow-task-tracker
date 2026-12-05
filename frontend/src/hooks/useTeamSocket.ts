import { useEffect, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import type { AppNotification, BugReport, PresenceUpdatePayload, Task } from '../types';

interface UseTeamSocketOptions {
  token: string | null;
  teamId: string | null;
  onTaskCreated: (task: Task) => void;
  onTaskUpdated: (task: Task) => void;
  onTaskDeleted: (payload: { id: string }) => void;
  onTeamUpdated: () => void;
  onPresenceUpdated: (payload: PresenceUpdatePayload) => void;
  onNotification: (notification: AppNotification) => void;
  onBugCreated: (bug: BugReport) => void;
  onBugUpdated: (bug: BugReport) => void;
  onBugDeleted: (payload: { id: string }) => void;
}

export function useTeamSocket({
  token,
  teamId,
  onTaskCreated,
  onTaskUpdated,
  onTaskDeleted,
  onTeamUpdated,
  onPresenceUpdated,
  onNotification,
  onBugCreated,
  onBugUpdated,
  onBugDeleted,
}: UseTeamSocketOptions) {
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!token || !teamId) return;

    const socket: Socket = io('/', {
      auth: { token },
      transports: ['websocket', 'polling'],
    });

    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));
    socket.on('task:created', onTaskCreated);
    socket.on('task:updated', onTaskUpdated);
    socket.on('task:deleted', onTaskDeleted);
    socket.on('team:updated', onTeamUpdated);
    socket.on('presence:updated', onPresenceUpdated);
    socket.on('notification:new', onNotification);
    socket.on('bug:created', onBugCreated);
    socket.on('bug:updated', onBugUpdated);
    socket.on('bug:deleted', onBugDeleted);

    return () => {
      socket.disconnect();
      setConnected(false);
    };
  }, [
    token,
    teamId,
    onTaskCreated,
    onTaskUpdated,
    onTaskDeleted,
    onTeamUpdated,
    onPresenceUpdated,
    onNotification,
    onBugCreated,
    onBugUpdated,
    onBugDeleted,
  ]);

  return { connected };
}
