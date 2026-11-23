import { Readable } from "node:stream";
import { buffer } from "node:stream/consumers";
import { constants, zstdCompressSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { ZstdFramesDecompress } from "./zstdFrames.ts";

/** Skippable frame of `size` bytes of content, as written by pzstd. */
function skippable(size: number): Buffer {
  const frame = Buffer.alloc(8 + size, 0xab);
  frame.writeUInt32LE(0x184d2a50, 0);
  frame.writeUInt32LE(size, 4);
  return frame;
}

/** Runs `input` through the decompressor in chunks of `chunkSize` bytes. */
async function decompress(input: Buffer, chunkSize: number): Promise<string> {
  const chunks: Buffer[] = [];
  for (let start = 0; start < input.length; start += chunkSize) {
    chunks.push(input.subarray(start, start + chunkSize));
  }
  const output = await buffer(
    Readable.from(chunks).pipe(new ZstdFramesDecompress()),
  );
  return output.toString();
}

const TEXT_A = "PuzzleId,FEN,Moves\n".repeat(2000) + "abc".repeat(70000);
const TEXT_B = "00008,r6k/pp2r2p/4Rp1Q/3p4 b - - 0 24,f2g3 e6e7\n".repeat(3000);

describe("ZstdFramesDecompress", () => {
  it("decompresses every frame and skips the skippable ones", async () => {
    const withChecksum = zstdCompressSync(Buffer.from(TEXT_A), {
      params: { [constants.ZSTD_c_checksumFlag]: 1 },
    });
    const plain = zstdCompressSync(Buffer.from(TEXT_B));
    const input = Buffer.concat([
      skippable(4),
      withChecksum,
      skippable(4),
      plain,
      skippable(0),
    ]);
    for (const chunkSize of [1, 7, 4096, input.length]) {
      expect(await decompress(input, chunkSize)).toBe(TEXT_A + TEXT_B);
    }
  });

  it("rejects data that is not zstd", async () => {
    await expect(
      decompress(Buffer.from("not a zstd stream"), 4),
    ).rejects.toThrow(/Not a zstd frame/);
  });

  it("rejects a truncated stream", async () => {
    const frame = zstdCompressSync(Buffer.from(TEXT_B));
    await expect(
      decompress(frame.subarray(0, frame.length - 5), 64),
    ).rejects.toThrow(/Truncated/);
  });
});
