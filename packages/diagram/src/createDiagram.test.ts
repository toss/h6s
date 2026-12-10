import { describe, expect, it, vi } from "vitest";
import { applyTransaction } from "./applyTransaction";
import { createDiagram } from "./createDiagram";
import type { FlowchartDocument } from "./flowchart/flowchartSchema";
import { replayDiagram } from "./replayDiagram";

const initial = {
  kind: "flowchart",
  version: 1,
  nodes: [{ id: "checkout", kind: "start", label: "Checkout" }],
  edges: [],
} satisfies FlowchartDocument;

const retry = { type: "addNode", node: { id: "retry", kind: "process", label: "Retry payment" } } as const;
const connect = {
  type: "connect",
  edge: { id: "failed", source: "checkout", target: "retry", label: "Failure" },
} as const;

describe("applyTransaction", () => {
  it("validates references using the complete batch and leaves the original document alone", () => {
    expect(applyTransaction(initial, [connect, retry])).toMatchObject({
      ok: true,
      document: { nodes: [...initial.nodes, retry.node], edges: [connect.edge] },
    });
    expect(initial.nodes).toHaveLength(1);
    expect(initial.edges).toHaveLength(0);
  });

  it("diagnoses invalid commands and duplicates at the command that caused them", () => {
    expect(applyTransaction(initial, [{ type: "renameNode", id: "checkout", label: 4 }])).toMatchObject({
      ok: false,
      diagnostics: [{ code: "INVALID_COMMAND", path: ["commands", 0, "label"] }],
    });
    expect(applyTransaction(initial, [retry, retry])).toMatchObject({
      ok: false,
      diagnostics: [{ code: "DUPLICATE_NODE_ID", path: ["commands", 1, "node", "id"] }],
    });
  });
});

describe("createDiagram and replayDiagram", () => {
  it("rejects nested dispatch during layout and commits the next transaction with the next revision", () => {
    const rename = [{ type: "renameNode", id: "checkout", label: "Begin payment" }] as const;
    const duringLayout = vi.fn();
    const diagram = createDiagram(initial, {
      nodeSize() {
        duringLayout();
        return { width: 156, height: 64 };
      },
    });
    const listener = vi.fn();
    diagram.subscribe(listener);
    duringLayout.mockImplementationOnce(() => {
      expect(diagram.dispatch(rename)).toMatchObject({
        ok: false,
        diagnostics: [{ code: "TRANSACTION_IN_PROGRESS" }],
      });
    });

    expect(diagram.dispatch([retry])).toMatchObject({ ok: true, event: { revision: 1 } });
    expect(diagram.getSnapshot().document.nodes[0].label).toBe("Checkout");
    expect(listener).toHaveBeenCalledTimes(1);
    expect(diagram.dispatch(rename)).toMatchObject({ ok: true, event: { revision: 2 } });

    const { document, events } = diagram.getSnapshot();
    expect(document.nodes[0].label).toBe("Begin payment");
    expect(replayDiagram(initial, events)).toEqual({ ok: true, document, revision: 2 });
  });

  it("releases the commit guard after a layout callback throws", () => {
    const duringLayout = vi.fn();
    const diagram = createDiagram(initial, {
      nodeSize() {
        duringLayout();
        return { width: 156, height: 64 };
      },
    });
    const before = diagram.getSnapshot();
    duringLayout.mockImplementationOnce(() => {
      throw new Error("Layout failed");
    });

    expect(() => diagram.dispatch([retry])).toThrow("Layout failed");
    expect(diagram.getSnapshot()).toBe(before);
    expect(diagram.dispatch([retry])).toMatchObject({ ok: true, event: { revision: 1 } });
  });

  it("preserves the snapshot, log and notifications when a batch is rejected", () => {
    const diagram = createDiagram(initial);
    const before = diagram.getSnapshot();
    const listener = vi.fn();
    const unsubscribe = diagram.subscribe(listener);

    expect(diagram.dispatch([{ type: "renameNode", id: "checkout", label: "Discard this" }, connect])).toMatchObject({
      ok: false,
      diagnostics: [{ code: "UNKNOWN_NODE", path: ["commands", 1, "edge", "target"] }],
    });
    expect(diagram.getSnapshot()).toBe(before);
    expect(before.events).toEqual([]);
    expect(listener).not.toHaveBeenCalled();

    expect(diagram.dispatch([retry, connect], "ai")).toMatchObject({ ok: true, event: { revision: 1 } });
    expect(diagram.getSnapshot().layout.edges).toHaveLength(1);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(diagram.getInitialSnapshot()).toBe(before);
    unsubscribe();
    diagram.dispatch([{ type: "renameNode", id: "checkout", label: "Begin payment" }]);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("rebuilds interleaved AI and user changes using only the serialized event log", () => {
    const diagram = createDiagram(initial);
    diagram.dispatch([{ type: "renameNode", id: "checkout", label: "Begin payment" }]);
    diagram.dispatch([connect], "ai");
    diagram.dispatch([retry, connect], "ai");

    const snapshot = diagram.getSnapshot();
    expect(snapshot.document.nodes[0].label).toBe("Begin payment");
    expect(snapshot.events.map((event) => [event.revision, event.source])).toEqual([
      [1, "user"],
      [2, "ai"],
    ]);

    const encoded: unknown = JSON.parse(JSON.stringify(snapshot.events));
    expect(replayDiagram(initial, encoded)).toEqual({ ok: true, document: snapshot.document, revision: 2 });
    expect(replayDiagram(initial, [snapshot.events[1]])).toMatchObject({
      ok: false,
      diagnostics: [{ code: "INVALID_REVISION", path: ["events", 0, "revision"] }],
    });
  });

  it("does not retain mutable references from an incoming command", () => {
    const diagram = createDiagram(initial);
    const command = { ...retry, node: { ...retry.node, label: String(retry.node.label) } };
    diagram.dispatch([command]);
    command.node.label = "Changed outside the store";

    const snapshot = diagram.getSnapshot();
    expect(snapshot.document.nodes[1].label).toBe("Retry payment");
    expect(snapshot.events[0].commands[0]).toEqual(retry);
  });
});
