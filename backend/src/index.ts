import http from 'http';
import fs from 'fs';
import path from 'path';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env';
import { initSocket } from './lib/socket';
import teamsRoutes from './routes/teams.routes';
import tasksRoutes from './routes/tasks.routes';
import bugsRoutes from './routes/bugs.routes';
import groupsRoutes from './routes/groups.routes';
import { mcpEndpointRouter, mcpTokensRouter } from './routes/mcp.routes';
import { errorHandler } from './middleware/errorHandler';

const app = express();

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: false,
  })
);
app.use(
  cors({
    origin: env.corsOrigin === '*' ? true : env.corsOrigin.split(',').map((o) => o.trim()),
    credentials: true,
  })
);
app.use(express.json({ limit: '5mb' }));
app.use('/uploads', express.static(path.resolve(process.cwd(), 'uploads')));

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.use('/api/teams', teamsRoutes);
app.use('/api', tasksRoutes);
app.use('/api', bugsRoutes);
app.use('/api', groupsRoutes);
app.use('/api', mcpTokensRouter);
app.use('/mcp', mcpEndpointRouter);

// Serve built frontend in production when present
const frontendDist = path.resolve(process.cwd(), '../frontend/dist');
if (fs.existsSync(frontendDist)) {
  app.use(express.static(frontendDist));
  app.get('*', (req, res, next) => {
    if (
      req.path.startsWith('/api') ||
      req.path.startsWith('/mcp') ||
      req.path.startsWith('/uploads') ||
      req.path.startsWith('/socket.io')
    ) {
      return next();
    }
    res.sendFile(path.join(frontendDist, 'index.html'));
  });
}

app.use(errorHandler);

const server = http.createServer(app);
initSocket(server);

server.listen(env.port, '0.0.0.0', () => {
  console.log(`OneWayTasks running on http://0.0.0.0:${env.port}`);
});
