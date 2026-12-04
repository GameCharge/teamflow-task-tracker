import http from 'http';
import path from 'path';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env';
import { initSocket } from './lib/socket';
import teamsRoutes from './routes/teams.routes';
import tasksRoutes from './routes/tasks.routes';
import bugsRoutes from './routes/bugs.routes';
import { errorHandler } from './middleware/errorHandler';

const app = express();

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);
app.use(
  cors({
    origin: env.corsOrigin.split(',').map((o) => o.trim()),
    credentials: true,
  })
);
app.use(express.json({ limit: '1mb' }));
app.use('/uploads', express.static(path.resolve(process.cwd(), 'uploads')));

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.use('/api/teams', teamsRoutes);
app.use('/api', tasksRoutes);
app.use('/api', bugsRoutes);

app.use(errorHandler);

const server = http.createServer(app);
initSocket(server);

server.listen(env.port, () => {
  console.log(`OneWayTasks API running on http://localhost:${env.port}`);
});
