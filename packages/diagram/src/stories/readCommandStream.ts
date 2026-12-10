function parseLine(line: string) {
  try {
    const commands: unknown = JSON.parse(line);
    return { ok: true as const, commands };
  } catch {
    return { ok: false as const, message: "INVALID_JSON · Expected a JSON command array." };
  }
}

export async function* readCommandStream(chunks: AsyncIterable<string>) {
  let pending = "";
  for await (const chunk of chunks) {
    const lines = (pending + chunk).split("\n");
    pending = lines.pop() ?? "";
    for (const line of lines) {
      if (line.trim()) yield parseLine(line);
    }
  }
  if (pending.trim()) yield parseLine(pending);
}
