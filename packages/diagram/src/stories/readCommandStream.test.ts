import { describe, expect, it } from "vitest";
import { readCommandStream } from "./readCommandStream";

async function* stream(...chunks: string[]) {
  yield* chunks;
}

describe("readCommandStream", () => {
  it("yields complete batches across split chunks and reports malformed lines", async () => {
    const commands = [{ type: "renameNode", id: "checkout", label: "Start checkout" }];
    const line = JSON.stringify(commands);
    const reader = readCommandStream(
      stream(line.slice(0, 15), `${line.slice(15)}\r\n{\n\n${line.slice(0, 8)}`, line.slice(8)),
    );

    expect(await reader.next()).toMatchObject({ done: false, value: { ok: true, commands } });
    expect(await reader.next()).toMatchObject({ done: false, value: { ok: false } });
    expect(await reader.next()).toMatchObject({ done: false, value: { ok: true, commands } });
    expect((await reader.next()).done).toBe(true);
  });
});
