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
  const minEndOffset = Math.max(0, buffer.length - 22 - 0xffff);
  let endOffset = -1;

  for (let offset = buffer.length - 22; offset >= minEndOffset; offset -= 1) {
    if (buffer.readUInt32LE(offset) === 0x06054b50) {
      endOffset = offset;
      break;
    }
  }

  if (endOffset < 0) throw new Error("ZIP end record not found");

  const entryCount = buffer.readUInt16LE(endOffset + 10);
  let offset = buffer.readUInt32LE(endOffset + 16);

  if (entryCount === 0xffff || offset === 0xffffffff) {
    throw new Error("ZIP64 archives are not supported");
  }

  for (let index = 0; index < entryCount; index += 1) {
    if (offset > buffer.length - 46 || buffer.readUInt32LE(offset) !== 0x02014b50) {
      throw new Error("Invalid ZIP central directory");
    }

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
  if (entry.localOffset > buffer.length - 30 || buffer.readUInt32LE(entry.localOffset) !== 0x04034b50) {
    throw new Error("Invalid ZIP local file header");
  }

  const nameLength = buffer.readUInt16LE(entry.localOffset + 26);
  const extraLength = buffer.readUInt16LE(entry.localOffset + 28);
  const dataOffset = entry.localOffset + 30 + nameLength + extraLength;
  if (dataOffset + entry.compressedSize > buffer.length) {
    throw new Error("Truncated ZIP entry");
  }
  const compressed = buffer.subarray(dataOffset, dataOffset + entry.compressedSize);

  const image = entry.method === 0
    ? compressed
    : entry.method === 8
      ? inflateRawSync(compressed)
      : null;

  if (!image) throw new Error("Unsupported ZIP compression method");
  if (image.length !== entry.uncompressedSize) throw new Error("Invalid ZIP entry size");
  return image;
}

export async function GET() {
  const archivePath = path.join(process.cwd(), "Logo CY-BUSINESS-png.zip");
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
}
