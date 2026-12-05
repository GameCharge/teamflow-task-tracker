import { Router, type Request, type Response } from 'express';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { z } from 'zod';
import {
  authenticate,
  enforceTeamParam,
  type AuthenticatedRequest,
} from '../middleware/auth';
import {
  authenticateMcpBearer,
  createUserMcpToken,
  listUserMcpTokens,
  revokeUserMcpToken,
} from '../services/mcpToken.service';
import { createOneWayMcpServer } from '../mcp/mcpServer';

const param = (value: string | string[] | undefined): string =>
  Array.isArray(value) ? value[0] : (value ?? '');

const createTokenSchema = z.object({
  name: z.string().trim().max(60).optional(),
});

// 1. REST endpoints for managing personal MCP API tokens (/api/teams/:teamId/mcp-tokens)
export const mcpTokensRouter = Router();

mcpTokensRouter.get(
  '/teams/:teamId/mcp-tokens',
  authenticate,
  enforceTeamParam,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const tokens = await listUserMcpTokens(req.user!);
      res.json({ tokens });
    } catch (err) {
      next(err);
    }
  }
);

mcpTokensRouter.post(
  '/teams/:teamId/mcp-tokens',
  authenticate,
  enforceTeamParam,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const { name } = createTokenSchema.parse(req.body ?? {});
      const result = await createUserMcpToken(req.user!, name);
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  }
);

mcpTokensRouter.delete(
  '/teams/:teamId/mcp-tokens/:tokenId',
  authenticate,
  enforceTeamParam,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const result = await revokeUserMcpToken(req.user!, param(req.params.tokenId));
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

// 2. Remote MCP Streamable HTTP endpoint (/mcp)
export const mcpEndpointRouter = Router();

function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
    return authHeader.slice(7).trim();
  }
  const queryToken = req.query.token;
  if (typeof queryToken === 'string' && queryToken.trim()) {
    return queryToken.trim();
  }
  return null;
}

mcpEndpointRouter.post('/', async (req: Request, res: Response) => {
  const rawToken = extractBearerToken(req);
  if (!rawToken) {
    res.status(401).json({
      jsonrpc: '2.0',
      error: {
        code: -32001,
        message: 'Unauthorized: missing Bearer token (Authorization: Bearer owt_...)',
      },
      id: null,
    });
    return;
  }

  const user = await authenticateMcpBearer(rawToken);
  if (!user) {
    res.status(401).json({
      jsonrpc: '2.0',
      error: {
        code: -32001,
        message: 'Unauthorized: invalid or revoked MCP token',
      },
      id: null,
    });
    return;
  }

  const server = createOneWayMcpServer(user);
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
  });

  res.on('close', () => {
    transport.close().catch(() => {});
    server.close().catch(() => {});
  });

  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (err) {
    console.error('MCP request error:', err);
    if (!res.headersSent) {
      res.status(500).json({
        jsonrpc: '2.0',
        error: {
          code: -32603,
          message: 'Internal MCP server error',
        },
        id: null,
      });
    }
  }
});

mcpEndpointRouter.get('/', (_req: Request, res: Response) => {
  res.status(405).json({
    jsonrpc: '2.0',
    error: {
      code: -32000,
      message: 'Method not allowed. Use POST /mcp for stateless Streamable HTTP MCP requests.',
    },
    id: null,
  });
});

mcpEndpointRouter.delete('/', (_req: Request, res: Response) => {
  res.status(405).json({
    jsonrpc: '2.0',
    error: {
      code: -32000,
      message: 'Method not allowed. Stateless MCP server does not use sessions.',
    },
    id: null,
  });
});
