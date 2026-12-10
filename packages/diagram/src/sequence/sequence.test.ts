import { describe, expect, it } from "vitest";
import {
  type SequenceDocument,
  type SequenceMessage,
  applyTransaction,
  createDiagram,
  layoutDiagram,
  replayDiagram,
  validateDiagram,
} from "../index";

const initial = {
  kind: "sequence",
  version: 1,
  participants: [
    { id: "client", label: "Client" },
    { id: "server", label: "Server" },
  ],
  messages: [],
} satisfies SequenceDocument;

const request = {
  id: "call",
  from: "client",
  to: "server",
  kind: "request",
  label: "GET /orders",
} satisfies SequenceMessage;
const response = {
  id: "result",
  from: "server",
  to: "client",
  kind: "response",
  label: "200 OK",
} satisfies SequenceMessage;

describe("sequence diagrams", () => {
  it("reports duplicate IDs and unknown message endpoints", () => {
    expect(
      validateDiagram({
        ...initial,
        participants: [...initial.participants, initial.participants[0]],
        messages: [request, { ...request, to: "missing" }],
      }),
    ).toMatchObject({
      ok: false,
      diagnostics: [
        { code: "DUPLICATE_PARTICIPANT_ID", path: ["participants", 2, "id"] },
        { code: "DUPLICATE_MESSAGE_ID", path: ["messages", 1, "id"] },
        { code: "UNKNOWN_PARTICIPANT", path: ["messages", 1, "to"] },
      ],
    });
  });

  it("rejects an invalid batch without committing its other messages", () => {
    const diagram = createDiagram(initial);
    const before = diagram.getSnapshot();
    const result = diagram.dispatch([
      { type: "addMessage", message: request },
      { type: "addMessage", message: { ...response, from: "missing" } },
    ]);

    expect(result).toMatchObject({
      ok: false,
      diagnostics: [{ code: "UNKNOWN_PARTICIPANT", path: ["commands", 1, "message", "from"] }],
    });
    expect(diagram.getSnapshot()).toBe(before);
  });

  it("can introduce a participant and add its message in the same transaction", () => {
    expect(
      applyTransaction(initial, [
        { type: "addMessage", message: { ...request, to: "payments" } },
        { type: "addParticipant", participant: { id: "payments", label: "Payments" } },
        { type: "addMessage", message: { ...response, from: "payments" } },
      ]),
    ).toMatchObject({
      ok: true,
      document: {
        participants: [...initial.participants, { id: "payments", label: "Payments" }],
        messages: [
          { ...request, to: "payments" },
          { ...response, from: "payments" },
        ],
      },
    });
  });

  it("keeps earlier message coordinates stable and replays the same order", () => {
    const diagram = createDiagram(initial);
    expect(diagram.dispatch([{ type: "addMessage", message: request }]).ok).toBe(true);
    const before = diagram.getSnapshot().layout;
    expect(diagram.dispatch([{ type: "addMessage", message: response }]).ok).toBe(true);

    const { document, layout, events } = diagram.getSnapshot();
    const [client, server] = layout.participants;
    const [first, second] = layout.messages;
    expect(first).toEqual(before.messages[0]);
    expect(first.points.map(({ x }) => x)).toEqual([client.lifeline.x, server.lifeline.x]);
    expect(second.points.map(({ x }) => x)).toEqual([server.lifeline.x, client.lifeline.x]);
    expect(second.points[0].y).toBeGreaterThan(first.points[0].y);
    expect(client.lifeline.endY).toBeGreaterThan(second.points[0].y);
    expect(replayDiagram(initial, JSON.parse(JSON.stringify(events)))).toEqual({ ok: true, document, revision: 2 });
  });

  it("routes a self-message back into the same lifeline within the diagram bounds", () => {
    const layout = layoutDiagram({ ...initial, messages: [{ ...request, from: "server" }] }, { messageGap: 40 });
    const points = layout.messages[0].points;
    expect(points).toHaveLength(4);
    expect(points[0].x).toBe(points[3].x);
    expect(points[3].y).toBeGreaterThan(points[0].y);
    expect(points.every(({ x, y }) => x >= 0 && x <= layout.width && y >= 0 && y <= layout.height)).toBe(true);
  });
});
