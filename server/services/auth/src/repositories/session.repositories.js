import redis from "../../../../shared/redis/redis.js";
import { SESSION_TTL } from "../../../lib/constant.js";

export async function setSession(userId, sessionId, user) {
  await Promise.all([
    redis.set(
      `session-${sessionId}`,
      {
        userId,
        name: user.name,
        email: user.email,
        avatar: user.avatar,
        planId: user.planId,
        credits: user.credits,
        totalCredits: user.totalCredits,
        planExpiresAt: user.planExpiresAt,
      },
      { ex: SESSION_TTL },
    ),
    redis.set(`user-session-${userId}`, { sessionId }),
  ]);
}

export async function deleteSession(sessionId) {
  const { userId } = (await redis.get(`session-${sessionId}`)) || {};
  await redis.del(`session-${sessionId}`);
  // Drop the user -> session pointer too, or setSession() would revive this session
  if (userId && (await getSessionByUserId(userId)) === sessionId) {
    await redis.del(`user-session-${userId}`);
  }
}

export async function getSessionByUserId(userId) {
  const sessionData = await redis.get(`user-session-${userId}`);

  return sessionData?.sessionId || null;
}
