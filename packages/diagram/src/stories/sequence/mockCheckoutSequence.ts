import type { SequenceDocument, SequenceMessage } from "../../index";
import { waitForStream } from "../waitForStream";

export const checkoutSequence: SequenceDocument = {
  kind: "sequence",
  version: 1,
  participants: [
    { id: "browser", label: "Browser" },
    { id: "api", label: "Checkout API" },
    { id: "payments", label: "Payment service" },
  ],
  messages: [],
};

const messages: readonly SequenceMessage[] = [
  { id: "checkout", from: "browser", to: "api", kind: "request", label: "POST /checkout" },
  { id: "authorize", from: "api", to: "payments", kind: "request", label: "Authorize payment" },
  { id: "approval", from: "payments", to: "api", kind: "response", label: "Authorization approved" },
  { id: "receipt", from: "api", to: "browser", kind: "response", label: "201 Created · receipt" },
];

export async function* mockCheckoutSequence(signal: AbortSignal) {
  for (const message of messages) {
    const line = `${JSON.stringify([{ type: "addMessage", message }])}\n`;
    const middle = Math.floor(line.length / 2);

    await waitForStream(650, signal);
    if (signal.aborted) return;
    yield line.slice(0, middle);

    await waitForStream(200, signal);
    if (signal.aborted) return;
    yield line.slice(middle);
  }
}
