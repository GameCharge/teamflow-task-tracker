import { useEffect, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import type { Task } from '../types';

interface UseTeamSocketOptions {
  token: string | null;
  teamId: string | null;
  onTaskCreated: (task: Task) => void;
  onTaskUpdated: (task: Task) => void;
  onTaskDeleted: (payload: { id: string }) => void;
  onTeamUpdated: () => void;
}

export function useTeamSocket({
  token,
  teamId,
  onTaskCreated,
  onTaskUpdated,
  onTaskDeleted,
  onTeamUpdated,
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

    return () => {
      socket.disconnect();
      setConnected(false);
    };
  }, [token, teamId, onTaskCreated, onTaskUpdated, onTaskDeleted, onTeamUpdated]);

  return { connected };
}
