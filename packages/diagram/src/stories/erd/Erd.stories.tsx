import { useState } from "react";
import {
  type DiagramSource,
  type ErdCommand,
  type ErdLayout,
  createDiagram,
  layoutDiagram,
  replayDiagram,
} from "../../index";
import { useDiagram } from "../../react";
import "../flowchart.css";
import "../streaming.css";
import { ErdPreview } from "./ErdPreview";
import "./erd.css";
import { customerMigration, orderSchema } from "./orderSchema";

export default { title: "Diagram/ERD", parameters: { layout: "fullscreen" } };

export function SchemaEvolution() {
  const [diagram] = useState(() => createDiagram(orderSchema));
  const { document, layout, events, revision } = useDiagram(diagram);
  const [error, setError] = useState<string>();
  const [restored, setRestored] = useState<ErdLayout>();
  const orders = document.tables.find(({ id }) => id === "orders");
  const migrated = document.tables.some(({ id }) => id === "customers");

  function apply(commands: readonly ErdCommand[], source: DiagramSource = "user") {
    const result = diagram.dispatch(commands, source);
    if (result.ok) {
      setRestored(undefined);
      setError(undefined);
    } else {
      setError(
        result.diagnostics.map(({ code, path, message }) => `${code} · ${path.join(".")} · ${message}`).join(" "),
      );
    }
  }

  function restore() {
    const result = replayDiagram(orderSchema, JSON.parse(JSON.stringify(events)));
    if (result.ok) {
      setRestored(layoutDiagram(result.document));
      setError(undefined);
    } else {
      setRestored(undefined);
      setError(result.diagnostics.map(({ message }) => message).join(" "));
    }
  }

  return (
    <main className="h6s-diagram-demo diagram-stream diagram-erd">
      <header className="diagram-intro">
        <h1>Order schema</h1>
        <p>Follow a relationship from a foreign-key column to the referenced primary key.</p>
      </header>
      <div className="diagram-workspace">
        <section className="diagram-panel" aria-label="Schema changes">
          <h2>Schema changes</h2>
          <form
            className="diagram-stream-edit"
            onSubmit={(event) => {
              event.preventDefault();
              const name = new FormData(event.currentTarget).get("name");
              if (typeof name === "string") apply([{ type: "renameTable", tableId: "orders", name: name.trim() }]);
            }}
          >
            <label htmlFor="diagram-erd-table-name">Orders table name</label>
            <div>
              <input
                id="diagram-erd-table-name"
                name="name"
                key={orders?.name}
                defaultValue={orders?.name}
                required
                maxLength={120}
              />
              <button type="submit">Rename table</button>
            </div>
          </form>
          <div className="diagram-actions">
            <button type="button" disabled={migrated} onClick={() => apply(customerMigration, "system")}>
              Add customer relationship
            </button>
            <button type="button" disabled={revision === 0} onClick={restore}>
              Restore from log
            </button>
          </div>
          <p className="diagram-stream-status" role="status">
            Revision {revision} · {layout.tables.length} tables · {layout.relations.length} relations
          </p>
          {error && (
            <p className="diagram-stream-error diagram-stream-message" role="alert">
              {error}
            </p>
          )}
          {events.length > 0 && (
            <ol className="diagram-stream-events" aria-label="Confirmed transactions">
              {events.map((item) => (
                <li key={item.revision}>
                  <details>
                    <summary>
                      Revision {item.revision} · {item.source === "system" ? "Migration" : "You"} ·{" "}
                      {item.commands.map(({ type }) => type).join(" + ")}
                    </summary>
                    <pre>{JSON.stringify(item, null, 2)}</pre>
                  </details>
                </li>
              ))}
            </ol>
          )}
        </section>
        <div className="diagram-stream-previews">
          <section className="diagram-panel" aria-label="Live schema">
            <h2>Live schema</h2>
            <div className="diagram-preview">
              <ErdPreview layout={layout} />
            </div>
          </section>
          {restored && (
            <section className="diagram-panel" aria-label="Restored schema">
              <h2>Restored from log</h2>
              <div className="diagram-preview">
                <ErdPreview layout={restored} />
              </div>
            </section>
          )}
        </div>
      </div>
    </main>
  );
}
