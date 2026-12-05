import webpush from 'web-push';
import { env } from '../config/env';
import { prisma } from './prisma';
import type { SessionPayload } from './jwt';

let vapidConfigured = false;

if (env.vapidPublicKey && env.vapidPrivateKey) {
  try {
    webpush.setVapidDetails(env.vapidSubject, env.vapidPublicKey, env.vapidPrivateKey);
    vapidConfigured = true;
  } catch (err) {
    console.error('Failed to configure Web Push VAPID:', err);
  }
}

export function getVapidPublicKey(): string {
  return vapidConfigured ? env.vapidPublicKey : '';
}

export async function savePushSubscription(
  teamId: string,
  user: SessionPayload,
  sub: {
    endpoint: string;
    keys: {
      p256dh: string;
      auth: string;
    };
  }
) {
  await prisma.pushSubscription.upsert({
    where: { endpoint: sub.endpoint },
    update: {
      teamId,
      role: user.role,
      memberId: user.memberId ?? null,
      p256dh: sub.keys.p256dh,
      auth: sub.keys.auth,
    },
    create: {
      teamId,
      role: user.role,
      memberId: user.memberId ?? null,
      endpoint: sub.endpoint,
      p256dh: sub.keys.p256dh,
      auth: sub.keys.auth,
    },
  });
  return { success: true };
}

export async function sendWebPushToTarget(input: {
  teamId: string;
  targetRole: 'LEAD' | 'MEMBER';
  targetMemberId?: string | null;
  title: string;
  body: string;
  url?: string;
}) {
  if (!vapidConfigured) return;

  const where =
    input.targetRole === 'LEAD'
      ? { teamId: input.teamId, role: 'LEAD' }
      : { teamId: input.teamId, role: 'MEMBER', memberId: input.targetMemberId ?? '' };

  const subscriptions = await prisma.pushSubscription.findMany({ where });
  if (subscriptions.length === 0) return;

  const payload = JSON.stringify({
    title: input.title,
    body: input.body,
    url: input.url ?? '/',
  });

  await Promise.all(
    subscriptions.map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: {
              p256dh: sub.p256dh,
              auth: sub.auth,
            },
          },
          payload,
          { TTL: 60 * 60 * 12 }
        );
      } catch (err: unknown) {
        const statusCode = (err as { statusCode?: number })?.statusCode;
        if (statusCode === 404 || statusCode === 410) {
          // Subscription expired or unsubscribed — clean up
          await prisma.pushSubscription.delete({ where: { id: sub.id } }).catch(() => {});
        } else {
          console.error('Web Push delivery error:', statusCode ?? err);
        }
      }
    })
  );
}
