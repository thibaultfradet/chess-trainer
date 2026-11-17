// Decompresses a zstd archive made of several frames. The lichess exports
// are written by pzstd: a skippable frame before every zstd frame. node:zlib
// rejects the skippable frames ("Unknown frame descriptor") and stops after
// the first zstd frame, so the frames are found here, block by block (RFC
// 8878 §3.1), and each one is decompressed on its own.
import { Transform, type TransformCallback } from "node:stream";
import { zstdDecompressSync } from "node:zlib";

const ZSTD_MAGIC = 0xfd2fb528;
const SKIPPABLE_MAGIC = 0x184d2a50;
const SKIPPABLE_MASK = 0xfffffff0;

type Mode =
  | { kind: "frame" }
  | { kind: "skip"; left: number }
  | { kind: "block"; checksum: boolean }
  | { kind: "copy"; left: number; next: Mode };

/** Length of a zstd frame header, from its descriptor byte. */
function frameHeaderLength(descriptor: number): number {
  const contentSizeFlag = descriptor >> 6;
  const singleSegment = (descriptor >> 5) & 1;
  const dictionaryFlag = descriptor & 3;
  const windowLength = singleSegment ? 0 : 1;
  const dictionaryLength = [0, 1, 2, 4][dictionaryFlag] ?? 0;
  const contentSizeLength =
    contentSizeFlag === 0
      ? singleSegment
      : ([0, 2, 4, 8][contentSizeFlag] ?? 0);
  return 4 + 1 + windowLength + dictionaryLength + contentSizeLength;
}

export class ZstdFramesDecompress extends Transform {
  private pending: Buffer = Buffer.alloc(0);
  private mode: Mode = { kind: "frame" };
  /** Bytes of the zstd frame being read. */
  private frame: Buffer[] = [];

  override _transform(
    chunk: Buffer,
    _encoding: BufferEncoding,
    callback: TransformCallback,
  ): void {
    this.pending =
      this.pending.length === 0 ? chunk : Buffer.concat([this.pending, chunk]);
    try {
      this.consume();
      callback();
    } catch (error) {
      callback(error as Error);
    }
  }

  override _flush(callback: TransformCallback): void {
    const complete =
      this.pending.length === 0 &&
      this.mode.kind === "frame" &&
      this.frame.length === 0;
    callback(complete ? null : new Error("Truncated zstd stream"));
  }

  /** Decompresses the frame read so far. */
  private endFrame(): void {
    this.push(zstdDecompressSync(Buffer.concat(this.frame)));
    this.frame = [];
  }

  /** Handles as much of `pending` as possible. */
  private consume(): void {
    for (;;) {
      const mode = this.mode;
      const buffer = this.pending;
      if (mode.kind === "copy" || mode.kind === "skip") {
        if (buffer.length === 0) {
          return;
        }
        const length = Math.min(mode.left, buffer.length);
        if (mode.kind === "copy") {
          this.frame.push(buffer.subarray(0, length));
        }
        this.pending = buffer.subarray(length);
        const left = mode.left - length;
        if (left > 0) {
          this.mode = { ...mode, left };
          return;
        }
        this.mode = mode.kind === "copy" ? mode.next : { kind: "frame" };
        if (mode.kind === "copy" && mode.next.kind === "frame") {
          this.endFrame();
        }
      } else if (mode.kind === "frame") {
        if (buffer.length < 8) {
          return;
        }
        const magic = buffer.readUInt32LE(0);
        if ((magic & SKIPPABLE_MASK) >>> 0 === SKIPPABLE_MAGIC) {
          const left = buffer.readUInt32LE(4);
          this.pending = buffer.subarray(8);
          this.mode = left === 0 ? { kind: "frame" } : { kind: "skip", left };
        } else if (magic === ZSTD_MAGIC) {
          const descriptor = buffer[4] ?? 0;
          const length = frameHeaderLength(descriptor);
          if (buffer.length < length) {
            return;
          }
          this.frame.push(buffer.subarray(0, length));
          this.pending = buffer.subarray(length);
          this.mode = {
            kind: "block",
            checksum: ((descriptor >> 2) & 1) === 1,
          };
        } else {
          throw new Error(`Not a zstd frame: magic 0x${magic.toString(16)}`);
        }
      } else {
        if (buffer.length < 3) {
          return;
        }
        const header = buffer[0]! | (buffer[1]! << 8) | (buffer[2]! << 16);
        const last = (header & 1) === 1;
        const type = (header >> 1) & 3;
        const size = header >> 3;
        if (type === 3) {
          throw new Error("Reserved zstd block type");
        }
        this.frame.push(buffer.subarray(0, 3));
        this.pending = buffer.subarray(3);
        const next: Mode = !last
          ? mode
          : mode.checksum
            ? { kind: "copy", left: 4, next: { kind: "frame" } }
            : { kind: "frame" };
        // An RLE block holds one byte, repeated `size` times.
        const left = type === 1 ? 1 : size;
        if (left > 0) {
          this.mode = { kind: "copy", left, next };
        } else {
          this.mode = next;
          if (next.kind === "frame") {
            this.endFrame();
          }
        }
      }
    }
  }
}
