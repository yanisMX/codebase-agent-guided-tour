import { createGunzip } from "node:zlib";
import { extract as tarExtract } from "tar-stream";
import type { AnalysisConfig } from "@/config";
import { isSourcePath, isUnderSourceRoot } from "@/core/source-filter";

/**
 * Archive reader (T3): gunzip then tar, entirely in memory, never touching the disk. Enforces every
 * archive limit while streaming and aborts on the first breach.
 */

export type ArchiveRead =
  | { ok: true; listing: string[]; files: Map<string, string>; packageJson: unknown; sourceBytes: number }
  | { ok: false; refusal: { reason: "too_large" | "no_source_roots" | "not_typescript" } | { reason: "too_many_files"; count: number } }
  | { ok: false; error: "unreadable" };

class LimitError extends Error {}

/** Resolves on the next `drain` or on `close`, and leaves no listener behind. */
function drained(stream: { on(e: string, f: () => void): unknown; off(e: string, f: () => void): unknown }): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      stream.off("drain", done);
      stream.off("close", done);
      resolve();
    };
    stream.on("drain", done);
    stream.on("close", done);
  });
}

/** Normalised path segments (top-level folder stripped), or null when the entry is unsafe. */
export function normaliseEntryPath(name: string): string[] | null {
  if (name.includes("\0") || name.includes("\\") || name.startsWith("/") || /^[A-Za-z]:/.test(name)) return null;
  const parts = name.split("/");
  if (parts.includes("..")) return null;
  // GitHub wraps everything in one <owner>-<repo>-<sha>/ folder.
  return parts.filter((p) => p !== "" && p !== ".").slice(1);
}

export async function readArchive(
  archive: { contentLength?: number; body: ReadableStream<Uint8Array> },
  limits: AnalysisConfig["limits"],
): Promise<ArchiveRead> {
  const reader = archive.body.getReader();
  if (archive.contentLength !== undefined && archive.contentLength > limits.archiveCompressedBytes) {
    await reader.cancel().catch(() => {});
    return { ok: false, refusal: { reason: "too_large" } };
  }

  const gunzip = createGunzip();
  const tar = tarExtract();
  let failure: unknown;
  const fail = (error: unknown) => {
    if (failure !== undefined) return;
    failure = error;
    reader.cancel().catch(() => {});
    gunzip.destroy();
    tar.destroy();
  };
  const timer = setTimeout(() => fail(new LimitError("time")), limits.downloadParseMs);

  // 1. compressed bytes, counted as they arrive
  const pump = (async () => {
    let compressed = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      compressed += value.byteLength;
      if (compressed > limits.archiveCompressedBytes) throw new LimitError("compressed");
      if (!gunzip.write(value)) await drained(gunzip);
    }
    gunzip.end();
  })();

  // 2. uncompressed bytes, counted before they reach the tar parser
  const inflate = (async () => {
    let uncompressed = 0;
    for await (const chunk of gunzip) {
      uncompressed += (chunk as Buffer).byteLength;
      if (uncompressed > limits.archiveUncompressedBytes) throw new LimitError("uncompressed");
      if (!tar.write(chunk as Buffer)) await drained(tar);
    }
    tar.end(() => {});
  })();

  // 3. tar entries
  const listing: string[] = [];
  const files = new Map<string, string>();
  let packageJson: unknown = null;
  let entries = 0;
  let sourceCount = 0;
  let sourceBytes = 0;
  let rootsSeen = false;

  const walk = (async () => {
    for await (const entry of tar) {
      const header = entry.header;
      if (++entries > limits.archiveEntries) throw new LimitError("entries");

      // Only plain files and directories are interpreted; links, devices and FIFOs are skipped.
      const segments = header.type === "file" || header.type === "directory" ? normaliseEntryPath(header.name) : null;
      let want: "source" | "package.json" | null = null;
      if (segments) {
        if (isUnderSourceRoot(segments) && (header.type === "directory" || segments.length > 1)) rootsSeen = true;
        if (header.type === "file") {
          if (segments.length === 1 && segments[0] === "package.json" && header.size <= limits.packageJsonBytes) want = "package.json";
          else if (isSourcePath(segments) && header.size <= limits.bytesPerSourceFile) {
            sourceCount++;
            // Past the last allowed file only headers are counted, so the refusal can say how many there are.
            if (sourceCount <= limits.sourceFiles) want = "source";
          }
        }
      }

      if (!want) {
        for await (const chunk of entry) void chunk; // drain without buffering
        continue;
      }
      if (want === "source") {
        sourceBytes += header.size;
        if (sourceBytes > limits.totalSourceBytes) throw new LimitError("source bytes");
      }
      const chunks: Buffer[] = [];
      let received = 0;
      for await (const chunk of entry) {
        received += (chunk as Buffer).byteLength;
        if (received > header.size) throw new LimitError("entry larger than its header");
        chunks.push(chunk as Buffer);
      }
      const text = Buffer.concat(chunks).toString("utf8");
      if (want === "package.json") {
        try {
          packageJson = JSON.parse(text);
        } catch {
          packageJson = null;
        }
      } else {
        const path = segments!.join("/");
        listing.push(path);
        files.set(path, text);
      }
    }
  })();

  for (const task of [pump, inflate, walk]) task.catch(fail);
  await Promise.allSettled([pump, inflate, walk]);
  clearTimeout(timer);
  reader.cancel().catch(() => {});

  if (failure !== undefined) {
    return failure instanceof LimitError ? { ok: false, refusal: { reason: "too_large" } } : { ok: false, error: "unreadable" };
  }
  if (sourceCount > limits.sourceFiles) return { ok: false, refusal: { reason: "too_many_files", count: sourceCount } };
  if (!rootsSeen) return { ok: false, refusal: { reason: "no_source_roots" } };
  if (sourceCount === 0) return { ok: false, refusal: { reason: "not_typescript" } };
  return { ok: true, listing, files, packageJson, sourceBytes };
}
