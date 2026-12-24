import { readFile } from "node:fs/promises";
import { inflateRawSync } from "node:zlib";
import { NextResponse } from "next/server";
import path from "node:path";

export const runtime = "nodejs";

type ZipEntry = {
  name: string;
  method: number;
  compressedSize: number;
  uncompressedSize: number;
  localOffset: number;
};

function readZipEntries(buffer: Buffer): ZipEntry[] {
  const entries: ZipEntry[] = [];

  for (let offset = 0; offset <= buffer.length - 46;) {
    if (buffer.readUInt32LE(offset) !== 0x02014b50) break;

    const method = buffer.readUInt16LE(offset + 10);
    const compressedSize = buffer.readUInt32LE(offset + 20);
    const uncompressedSize = buffer.readUInt32LE(offset + 24);
    const nameLength = buffer.readUInt16LE(offset + 28);
    const extraLength = buffer.readUInt16LE(offset + 30);
    const commentLength = buffer.readUInt16LE(offset + 32);
    const localOffset = buffer.readUInt32LE(offset + 42);
    const name = buffer.toString("utf8", offset + 46, offset + 46 + nameLength);

    entries.push({ name, method, compressedSize, uncompressedSize, localOffset });
    offset += 46 + nameLength + extraLength + commentLength;
  }

  return entries;
}

function extractEntry(buffer: Buffer, entry: ZipEntry) {
  const nameLength = buffer.readUInt16LE(entry.localOffset + 26);
  const extraLength = buffer.readUInt16LE(entry.localOffset + 28);
  const dataOffset = entry.localOffset + 30 + nameLength + extraLength;
  const compressed = buffer.subarray(dataOffset, dataOffset + entry.compressedSize);

  if (entry.method === 0) return compressed;
  if (entry.method === 8) return inflateRawSync(compressed);
  throw new Error("Unsupported ZIP compression method");
}

export async function GET() {
  const archivePath = path.join(process.cwd(), "Logo CY-BUSINESS-png.zip");

  try {
    const archive = await readFile(archivePath);
    const entries = readZipEntries(archive).filter((entry) =>
      !entry.name.endsWith("/") && /\.png$/i.test(entry.name),
    );

    if (entries.length === 0) {
      return NextResponse.json({ error: "Aucun PNG trouvé dans l’archive." }, { status: 404 });
    }

    entries.sort((a, b) => {
      const score = (entry: ZipEntry) => {
        const name = entry.name.toLowerCase();
        if (name.includes("business") && name.includes("logo")) return 0;
        if (name.includes("business")) return 1;
        if (name.includes("logo")) return 2;
        return 3;
      };
      return score(a) - score(b);
    });

    const image = extractEntry(archive, entries[0]);
    return new NextResponse(new Uint8Array(image), {
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "public, max-age=86400",
      },
    });
  } catch {
    return NextResponse.json({ error: "Logo CY-BUSINESS indisponible." }, { status: 404 });
  }
}
