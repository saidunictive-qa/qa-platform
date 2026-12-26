import { db } from "./db.ts";

export async function audience(projectId: string, { members = false, leads = false, officers = false }) {
  const users = await db.user.findMany({
    where: {
      active: true,
      OR: [
        ...(members ? [{ memberships: { some: { projectId } } }] : []),
        ...(officers
          ? [
              { role: "OFFICER" as const, memberships: { some: { projectId } } },
              { role: "OFFICER" as const, associates: { some: { memberships: { some: { projectId } } } } },
            ]
          : []),
        ...(leads ? [{ role: "LEAD" as const }] : []),
      ],
    },
    select: { id: true },
  });
  return users.map((u) => u.id);
}

export async function notify(
  userIds: (string | null | undefined)[],
  projectId: string,
  message: string,
  actorId?: string,
  link = `/projects/${projectId}`,
) {
  const ids = [...new Set(userIds)].filter((id): id is string => !!id && id !== actorId);
  if (ids.length) await db.notification.createMany({ data: ids.map((userId) => ({ userId, message, link })) });
}
