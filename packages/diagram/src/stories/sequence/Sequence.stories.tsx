import { useEffect, useRef, useState } from "react";
import { createDiagram } from "../../index";
import { useDiagram } from "../../react";
import "../flowchart.css";
import "../streaming.css";
import { readCommandStream } from "../readCommandStream";
import { SequencePreview } from "./SequencePreview";
import { checkoutSequence, mockCheckoutSequence } from "./mockCheckoutSequence";
import "./sequence.css";

export default { title: "Diagram/Sequence", parameters: { layout: "fullscreen" } };

type Status = "Ready" | "Streaming" | "Complete" | "Stopped" | "Error";

export function RequestResponseStream() {
  const [diagram, setDiagram] = useState(() => createDiagram(checkoutSequence));
  const { layout, revision, events } = useDiagram(diagram);
  const [status, setStatus] = useState<Status>("Ready");
  const [error, setError] = useState<string>();
  const active = useRef<AbortController | null>(null);

  useEffect(() => () => active.current?.abort(), []);

  async function start() {
    if (active.current) return;

    const controller = new AbortController();
    const nextDiagram = createDiagram(checkoutSequence);
    active.current = controller;
    setDiagram(nextDiagram);
    setStatus("Streaming");
    setError(undefined);

    try {
      for await (const batch of readCommandStream(mockCheckoutSequence(controller.signal))) {
        if (controller.signal.aborted) return;
        if (!batch.ok) {
          throw new Error(batch.message);
        }

        const result = nextDiagram.dispatch(batch.commands, "system");
        if (!result.ok) {
          throw new Error(result.diagnostics.map(({ message }) => message).join(" "));
        }
      }
      if (!controller.signal.aborted) setStatus("Complete");
    } catch (reason) {
      if (controller.signal.aborted) return;
      setError(reason instanceof Error ? reason.message : "Unable to render the sequence.");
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

  return (
    <main className="h6s-diagram-demo diagram-stream diagram-sequence">
      <header className="diagram-intro">
        <h1>Checkout sequence</h1>
        <p>Watch a simulated checkout stream add requests and responses in order.</p>
      </header>
      <div className="diagram-workspace">
        <section className="diagram-panel" aria-label="Message stream">
          <h2>Message stream</h2>
          <div className="diagram-actions">
            <button type="button" disabled={status === "Streaming"} onClick={start}>
              {status === "Ready" ? "Start stream" : "Replay stream"}
            </button>
            {status === "Streaming" && (
              <button type="button" onClick={stop}>
                Stop
              </button>
            )}
          </div>
          <p className="diagram-stream-status" role="status">
            {status} · Revision {revision} · {layout.messages.length} messages
          </p>
          {error && (
            <p className="diagram-stream-error diagram-stream-message" role="alert">
              {error}
            </p>
          )}
          {events.length > 0 && (
            <ol className="diagram-stream-events" aria-label="Confirmed transactions">
              {events.map((event) => (
                <li key={event.revision}>
                  <details>
                    <summary>
                      Revision {event.revision} ·{" "}
                      {event.commands
                        .map((command) =>
                          command.type === "addMessage" ? command.message.label : command.participant.label,
                        )
                        .join(", ")}
                    </summary>
                    <pre>{JSON.stringify(event, null, 2)}</pre>
                  </details>
                </li>
              ))}
            </ol>
          )}
        </section>
        <section className="diagram-panel" aria-label="Live sequence">
          <h2>Live sequence</h2>
          <div className="diagram-preview">
            <SequencePreview layout={layout} />
          </div>
        </section>
      </div>
    </main>
  );
}
