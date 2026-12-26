import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import type { Express, Request } from "express";

// Precompute CRC-32 lookup table for minimal zero-dependency ZIP archive generation
const crcTable = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[i] = c >>> 0;
}

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function buildZip(entries: { name: string; data: Buffer }[]): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const { name, data } of entries) {
    const nameBuf = Buffer.from(name, "utf8");
    const crc = crc32(data);
    const size = data.length;

    // Local file header (30 bytes + filename)
    const local = Buffer.alloc(30 + nameBuf.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4); // version needed
    local.writeUInt16LE(0x0800, 6); // UTF-8 flag
    local.writeUInt16LE(0, 8); // method 0 (STORE)
    local.writeUInt16LE(0, 10); // mod time
    local.writeUInt16LE(0, 12); // mod date
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(size, 18);
    local.writeUInt32LE(size, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    nameBuf.copy(local, 30);

    // Central directory header (46 bytes + filename)
    const central = Buffer.alloc(46 + nameBuf.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4); // version made by
    central.writeUInt16LE(20, 6); // version needed
    central.writeUInt16LE(0x0800, 8); // UTF-8 flag
    central.writeUInt16LE(0, 10); // method 0 (STORE)
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(size, 20);
    central.writeUInt32LE(size, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt16LE(0, 30); // extra len
    central.writeUInt16LE(0, 32); // comment len
    central.writeUInt16LE(0, 34); // disk start
    central.writeUInt16LE(0, 36); // internal attr
    central.writeUInt32LE(0, 38); // external attr
    central.writeUInt32LE(offset, 42);
    nameBuf.copy(central, 46);

    localParts.push(local, data);
    centralParts.push(central);
    offset += local.length + data.length;
  }

  const centralBuf = Buffer.concat(centralParts);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralBuf.length, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralBuf, end]);
}

function requestOrigin(req: Request): string {
  const proto = req.get("x-forwarded-proto")?.split(",")[0].trim() || req.protocol || "http";
  const host = req.get("x-forwarded-host")?.split(",")[0].trim() || req.get("host") || "127.0.0.1:3000";
  try {
    const parsed = new URL(`${proto}://${host}`);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") return parsed.origin;
  } catch {
    // ignore malformed headers
  }
  return "http://127.0.0.1:3000";
}

function customizeFile(fileName: string, raw: Buffer, origin: string): Buffer {
  if (fileName === "background.js") {
    const text = raw.toString("utf8").replace(
      'const APP = "http://127.0.0.1:3000";',
      `const APP = ${JSON.stringify(origin)};`,
    );
    return Buffer.from(text, "utf8");
  }
  if (fileName === "bridge.js") {
    const text = raw.toString("utf8").replace(
      '!["3000", "8081"].includes(location.port)',
      `(location.origin !== ${JSON.stringify(origin)} && !["3000", "8081"].includes(location.port))`,
    );
    return Buffer.from(text, "utf8");
  }
  if (fileName === "manifest.json") {
    const manifest = JSON.parse(raw.toString("utf8"));
    const bridgeScript = manifest.content_scripts?.find((s: { js?: string[] }) => s.js?.includes("bridge.js"));
    if (bridgeScript?.matches && Array.isArray(bridgeScript.matches)) {
      const pattern = `${origin}/*`;
      if (!bridgeScript.matches.includes(pattern)) bridgeScript.matches.push(pattern);
    }
    return Buffer.from(JSON.stringify(manifest, null, 2), "utf8");
  }
  return raw;
}

export function extensionRoutes(app: Express) {
  app.get("/api/extension/download", (req, res) => {
    const dir = resolve("extension");
    const origin = requestOrigin(req);
    const entries = readdirSync(dir)
      .filter((name) => !name.startsWith(".") && statSync(join(dir, name)).isFile())
      .sort()
      .map((name) => ({
        name: `qa-capture-extension/${name}`,
        data: customizeFile(name, readFileSync(join(dir, name)), origin),
      }));

    const zip = buildZip(entries);
    res.set({
      "Content-Type": "application/zip",
      "Content-Disposition": 'attachment; filename="qa-capture-extension.zip"',
      "X-Content-Type-Options": "nosniff",
    });
    res.send(zip);
  });
}
