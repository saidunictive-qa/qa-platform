// whatsapp through fonnte (https://docs.fonnte.com/api-send-message/), off until WA_TOKEN is set
import { db } from "./db.ts";

export const whatsappReady = () => !!process.env.WA_TOKEN;

export async function sendWhatsapp(targets: string[], message: string) {
  if (!whatsappReady() || !targets.length) return;
  const response = await fetch(process.env.WA_API_URL ?? "https://api.fonnte.com/send", {
    method: "POST",
    headers: { Authorization: process.env.WA_TOKEN! },
    body: new URLSearchParams({ target: targets.join(","), message }),
    signal: AbortSignal.timeout(10_000),
  });
  const result = (await response.json()) as { status?: boolean; Status?: boolean; reason?: string };
  if (!(result.status ?? result.Status)) throw new Error(result.reason ?? "WhatsApp menolak pesan");
}

export async function forwardToWhatsapp(userIds: string[], message: string, link: string) {
  if (!whatsappReady()) return;
  const users = await db.user.findMany({ where: { id: { in: userIds }, active: true, phone: { not: "" } } });
  const targets = users.map((u) => u.phone);
  if (process.env.WA_GROUP && link.includes("tab=bugs")) targets.push(process.env.WA_GROUP);
  const url = process.env.APP_URL ? `\n${process.env.APP_URL.replace(/\/$/, "")}${link}` : "";
  await sendWhatsapp(targets, `QA Unictive\n${message}${url}`);
}
