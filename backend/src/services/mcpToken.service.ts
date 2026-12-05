import crypto from 'crypto';
import { prisma } from '../lib/prisma';
import { verifySessionToken, type SessionPayload } from '../lib/jwt';
import { AppError } from '../middleware/auth';

const TOKEN_PREFIX = 'owt_';

function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

export async function listUserMcpTokens(user: SessionPayload) {
  const tokens = await prisma.apiToken.findMany({
    where: {
      teamId: user.teamId,
      role: user.role,
      memberId: user.role === 'LEAD' ? null : (user.memberId ?? '__NONE__'),
    },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      name: true,
      prefix: true,
      role: true,
      lastUsedAt: true,
      createdAt: true,
    },
  });

  return tokens.map((t) => ({
    id: t.id,
    name: t.name,
    prefix: t.prefix,
    role: t.role as 'LEAD' | 'MEMBER',
    lastUsedAt: t.lastUsedAt ? t.lastUsedAt.toISOString() : null,
    createdAt: t.createdAt.toISOString(),
  }));
}

export async function createUserMcpToken(user: SessionPayload, name?: string) {
  if (user.role === 'MEMBER' && !user.memberId) {
    throw new AppError('Не удалось определить текущего участника', 403, 'FORBIDDEN');
  }

  const label = (name?.trim() || 'MCP Agent').slice(0, 60);
  const rawSecret = crypto.randomBytes(32).toString('hex');
  const fullToken = `${TOKEN_PREFIX}${rawSecret}`;
  const tokenHash = hashToken(fullToken);
  const prefix = fullToken.slice(0, 12);

  const created = await prisma.apiToken.create({
    data: {
      teamId: user.teamId,
      role: user.role,
      memberId: user.role === 'LEAD' ? null : user.memberId!,
      name: label,
      tokenHash,
      prefix,
    },
    select: {
      id: true,
      name: true,
      prefix: true,
      role: true,
      lastUsedAt: true,
      createdAt: true,
    },
  });

  return {
    token: fullToken,
    record: {
      id: created.id,
      name: created.name,
      prefix: created.prefix,
      role: created.role as 'LEAD' | 'MEMBER',
      lastUsedAt: null,
      createdAt: created.createdAt.toISOString(),
    },
  };
}

export async function revokeUserMcpToken(user: SessionPayload, tokenId: string) {
  const existing = await prisma.apiToken.findFirst({
    where: {
      id: tokenId,
      teamId: user.teamId,
      role: user.role,
      memberId: user.role === 'LEAD' ? null : (user.memberId ?? '__NONE__'),
    },
  });

  if (!existing) {
    throw new AppError('Токен не найден', 404, 'TOKEN_NOT_FOUND');
  }

  await prisma.apiToken.delete({ where: { id: tokenId } });
  return { success: true };
}

/**
 * Resolves an MCP Bearer token (either `owt_...` ApiToken or standard JWT) to a SessionPayload.
 */
export async function authenticateMcpBearer(rawToken: string): Promise<SessionPayload | null> {
  const token = rawToken.trim();
  if (!token) return null;

  if (token.startsWith(TOKEN_PREFIX)) {
    const tokenHash = hashToken(token);
    const record = await prisma.apiToken.findUnique({
      where: { tokenHash },
      include: {
        member: { select: { id: true, name: true, isActive: true } },
      },
    });
    if (!record) return null;
    if (record.role === 'MEMBER' && (!record.member || !record.member.isActive)) {
      return null;
    }

    // Fire-and-forget lastUsedAt update
    prisma.apiToken
      .update({ where: { id: record.id }, data: { lastUsedAt: new Date() } })
      .catch(() => {});

    return {
      type: 'session',
      teamId: record.teamId,
      role: record.role === 'LEAD' ? 'LEAD' : 'MEMBER',
      memberId: record.role === 'LEAD' ? undefined : record.member?.id,
      memberName: record.role === 'LEAD' ? 'Тимлид' : record.member?.name,
    };
  }

  // Fallback: allow regular OneWay Tasks session JWT
  try {
    return verifySessionToken(token);
  } catch {
    return null;
  }
}
