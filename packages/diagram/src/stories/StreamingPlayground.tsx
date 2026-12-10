import { useEffect, useId, useRef, useState } from "react";
import { type DiagramStore, type FlowchartDocument, createDiagram, replayDiagram } from "../index";
import { useDiagram } from "../react";
import { SvgPreview } from "./flowchart/SvgPreview";
import { mockFlowchartResponse } from "./mockFlowchartResponse";
import { readCommandStream } from "./readCommandStream";
import "./streaming.css";

type Status = "Ready" | "Streaming" | "Paused for editing" | "Complete" | "Stopped" | "Error";
const initialDocument: FlowchartDocument = { kind: "flowchart", version: 1, nodes: [], edges: [] };

export function StreamingPlayground() {
  const [diagram, setDiagram] = useState(() => createDiagram(initialDocument));
  const { document, layout, revision, events } = useDiagram(diagram);
  const [status, setStatus] = useState<Status>("Ready");
  const [rejections, setRejections] = useState<string[]>([]);
  const [editError, setEditError] = useState<string>();
  const [restored, setRestored] = useState<DiagramStore>();
  const active = useRef<AbortController | null>(null);
  const resume = useRef<(() => void) | null>(null);
  const labelInput = useId();
  const checkout = document.nodes.find((node) => node.id === "checkout");
  const paused = status === "Paused for editing";
  const running = status === "Streaming" || paused;

  useEffect(() => () => active.current?.abort(), []);

  async function start() {
    if (active.current) return;

    const controller = new AbortController();
    const nextDiagram = createDiagram(initialDocument);
    active.current = controller;
    setDiagram(nextDiagram);
    setStatus("Streaming");
    setRejections([]);
    setEditError(undefined);
    setRestored(undefined);

    function beforeBranches() {
      setStatus("Paused for editing");
      return new Promise<void>((resolve) => {
        function finish() {
          controller.signal.removeEventListener("abort", finish);
          resume.current = null;
          resolve();
        }
        resume.current = finish;
        controller.signal.addEventListener("abort", finish, { once: true });
      });
    }

    try {
      const stream = mockFlowchartResponse(controller.signal, beforeBranches);
      for await (const batch of readCommandStream(stream)) {
        if (controller.signal.aborted) return;
        if (!batch.ok) {
          setRejections((previous) => [...previous, batch.message]);
          continue;
        }
        const result = nextDiagram.dispatch(batch.commands, "ai");
        if (!result.ok) {
          const messages = result.diagnostics.map(({ code, message }) => `${code} · ${message}`);
          setRejections((previous) => [...previous, ...messages]);
        }
      }
      if (!controller.signal.aborted) setStatus("Complete");
    } catch (reason) {
      if (controller.signal.aborted) return;
      setRejections((previous) => [
        ...previous,
        reason instanceof Error ? reason.message : "Unable to render the diagram.",
      ]);
      setStatus("Error");
    } finally {
      if (active.current === controller) active.current = null;
    }
  }

  function stop() {
    active.current?.abort();
    active.current = null;
    setStatus("Stopped");
  }

  function renameCheckout(label: string) {
    const result = diagram.dispatch([{ type: "renameNode", id: "checkout", label: label.trim() }]);
    setEditError(result.ok ? undefined : result.diagnostics.map(({ message }) => message).join(" "));
    if (result.ok) setRestored(undefined);
  }

  function restore() {
    const snapshot = diagram.getSnapshot();
    const result = replayDiagram(initialDocument, JSON.parse(JSON.stringify(snapshot.events)));
    if (result.ok) {
      setEditError(undefined);
      setRestored(createDiagram(result.document));
    } else {
      setRestored(undefined);
      setEditError(result.diagnostics.map(({ message }) => message).join(" "));
    }
  }

  return (
    <main className="h6s-diagram-demo diagram-stream">
      <header className="diagram-intro">
        <h1>AI streaming flowchart</h1>
        <p>
          Edit the checkout node while the simulated AI response is in progress, then restore the result from the log.
        </p>
      </header>
      <div className="diagram-workspace">
        <section className="diagram-panel" aria-label="Commands and transaction log">
          <h2>Commands and transaction log</h2>
          <div className="diagram-stream-prompt">
            <strong>Prompt</strong>
            <p>Map the checkout flow. Show a receipt on approval and retry the payment on failure.</p>
          </div>
          <div className="diagram-actions diagram-stream-controls">
            <button type="button" disabled={running} onClick={start}>
              {status === "Ready" ? "Generate flowchart" : "Replay stream"}
            </button>
            {paused && (
              <button
                type="button"
                onClick={() => {
                  setStatus("Streaming");
                  resume.current?.();
                }}
              >
                Continue AI
              </button>
            )}
            {running && (
              <button type="button" onClick={stop}>
                Stop
              </button>
            )}
            <button type="button" disabled={running || revision === 0} onClick={restore}>
              Restore from log
            </button>
          </div>
          <p className="diagram-stream-status" role="status">
            {status} · Revision {revision}
          </p>
          {checkout && (
            <form
              className="diagram-stream-edit"
              onSubmit={(event) => {
                event.preventDefault();
                const label = new FormData(event.currentTarget).get("label");
                if (typeof label === "string") renameCheckout(label);
              }}
            >
              <label htmlFor={labelInput}>Checkout node label</label>
              <div>
                <input
                  id={labelInput}
                  name="label"
                  key={checkout.label}
                  defaultValue={checkout.label}
                  required
                  maxLength={120}
                />
                <button type="submit">Rename node</button>
              </div>
              {paused && <p>Rename the node, then continue the AI response to generate the branches.</p>}
            </form>
          )}
          {editError && (
            <p className="diagram-stream-error diagram-stream-message" role="alert">
              {editError}
            </p>
          )}
          {rejections.length > 0 && (
            <details className="diagram-stream-message">
              <summary>Rejected by validation ({rejections.length})</summary>
              <p className="diagram-stream-error">{rejections.join(" · ")}</p>
            </details>
          )}
          {events.length > 0 && (
            <ol className="diagram-stream-events" aria-label="Confirmed transactions">
              {events.map((event) => (
                <li key={event.revision}>
                  <details>
                    <summary>
                      Revision {event.revision} · {event.source === "ai" ? "AI" : "You"} ·{" "}
                      {event.commands.map(({ type }) => type).join(" + ")}
                    </summary>
                    <pre>{JSON.stringify(event, null, 2)}</pre>
                  </details>
                </li>
              ))}
            </ol>
          )}
        </section>
        <div className="diagram-stream-previews">
          <section className="diagram-panel diagram-svg-panel" aria-label="Live flowchart">
            <h2>
              Live flowchart · {layout.nodes.length} nodes, {layout.edges.length} edges
            </h2>
            <div className="diagram-preview">
              {layout.nodes.length > 0 ? (
                <SvgPreview layout={layout} />
              ) : (
                <p className="diagram-stream-placeholder">
                  {running ? "Waiting for the first transaction…" : "Generate a flowchart to begin."}
                </p>
              )}
            </div>
          </section>
          {restored && (
            <RestoredPreview
              diagram={restored}
              matches={JSON.stringify(restored.getSnapshot().document) === JSON.stringify(document)}
            />
          )}
        </div>
      </div>
    </main>
  );
}

function RestoredPreview({ diagram, matches }: { diagram: DiagramStore; matches: boolean }) {
  const { layout } = useDiagram(diagram);
  return (
    <section className="diagram-panel diagram-svg-panel" aria-label="Restored flowchart">
      <h2>Restored from log · {matches ? "Matches the live document" : "Documents differ"}</h2>
      <div className="diagram-preview">
        <SvgPreview layout={layout} />
      </div>
    </section>
  );
}
