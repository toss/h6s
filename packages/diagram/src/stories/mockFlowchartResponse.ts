import type { DiagramCommand } from "../index";
import { waitForStream } from "./waitForStream";

const updates: readonly (readonly DiagramCommand[])[] = [
  [{ type: "addNode", node: { id: "checkout", kind: "start", label: "Checkout" } }],
  [
    { type: "addNode", node: { id: "authorize", kind: "process", label: "Authorize payment" } },
    { type: "connect", edge: { id: "submit", source: "checkout", target: "authorize" } },
  ],
  [
    { type: "addNode", node: { id: "approved", kind: "decision", label: "Approved?" } },
    { type: "connect", edge: { id: "check", source: "authorize", target: "approved" } },
  ],
  [
    { type: "addNode", node: { id: "receipt", kind: "end", label: "Show receipt" } },
    { type: "connect", edge: { id: "yes", source: "approved", target: "receipt", label: "Yes" } },
  ],
  [{ type: "connect", edge: { id: "no", source: "approved", target: "retry", label: "No" } }],
  [
    { type: "addNode", node: { id: "retry", kind: "process", label: "Retry payment" } },
    { type: "connect", edge: { id: "no", source: "approved", target: "retry", label: "No" } },
  ],
  [{ type: "connect", edge: { id: "try-again", source: "retry", target: "authorize" } }],
];

export async function* mockFlowchartResponse(signal: AbortSignal, beforeRetry: () => Promise<void>) {
  for (const [index, update] of updates.entries()) {
    if (index === 3) await beforeRetry();
    if (signal.aborted) return;
    const line = `${JSON.stringify(update)}\n`;
    const middle = Math.floor(line.length / 2);

    await waitForStream(850, signal);
    if (signal.aborted) return;
    yield line.slice(0, middle);

    await waitForStream(150, signal);
    if (signal.aborted) return;
    yield line.slice(middle);
  }
}
