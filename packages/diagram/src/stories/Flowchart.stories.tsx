import { useId, useState } from "react";
import type { FlowchartDocument } from "../index";
import { layoutDiagram, validateDiagram } from "../index";
import { StreamingPlayground } from "./StreamingPlayground";
import { HtmlPreview } from "./flowchart/HtmlPreview";
import { SvgPreview } from "./flowchart/SvgPreview";
import "./flowchart.css";

export default { title: "Diagram/Flowchart", parameters: { layout: "fullscreen" } };

const payment: FlowchartDocument = {
  kind: "flowchart",
  version: 1,
  nodes: [
    { id: "start", kind: "start", label: "Checkout" },
    { id: "authorize", kind: "process", label: "Authorize payment" },
    { id: "approved", kind: "decision", label: "Approved?" },
    { id: "receipt", kind: "end", label: "Show receipt" },
    { id: "retry", kind: "process", label: "Retry payment" },
  ],
  edges: [
    { id: "submit", source: "start", target: "authorize" },
    { id: "check", source: "authorize", target: "approved" },
    { id: "yes", source: "approved", target: "receipt", label: "Yes" },
    { id: "no", source: "approved", target: "retry", label: "No" },
    { id: "try-again", source: "retry", target: "authorize" },
  ],
};

const source = JSON.stringify(payment, null, 2);

function readSource(text: string) {
  let input: unknown;
  try {
    input = JSON.parse(text);
  } catch (error) {
    return {
      ok: false as const,
      errors: [{ code: "INVALID_JSON", path: "$", message: error instanceof Error ? error.message : "Invalid JSON." }],
    };
  }

  const result = validateDiagram(input);
  if (result.ok) {
    if (result.document.kind === "flowchart") {
      return { ok: true as const, layout: layoutDiagram(result.document) };
    }
    return {
      ok: false as const,
      errors: [{ code: "INVALID_DOCUMENT", path: "$.kind", message: "Expected a flowchart." }],
    };
  }

  return {
    ok: false as const,
    errors: result.diagnostics.map(({ code, path, message }) => ({
      code,
      path: path.reduce<string>((field, segment) => {
        if (typeof segment === "number") return `${field}[${segment}]`;
        if (/^[a-zA-Z_$][\w$]*$/.test(segment)) return `${field}.${segment}`;
        return `${field}[${JSON.stringify(segment)}]`;
      }, "$"),
      message,
    })),
  };
}

export function JsonPlayground() {
  const editorId = useId();
  const diagnosticsId = useId();
  const [text, setText] = useState(source);
  const [layout, setLayout] = useState(() => layoutDiagram(payment));
  const [errors, setErrors] = useState<readonly { code: string; path: string; message: string }[]>([]);

  function updateText(next: string) {
    const result = readSource(next);
    setText(next);
    setErrors(result.ok ? [] : result.errors);
    if (result.ok) setLayout(result.layout);
  }

  function loadBrokenEdge() {
    const edges = payment.edges.map((edge) => (edge.id === "yes" ? { ...edge, target: "missing-node" } : edge));
    updateText(JSON.stringify({ ...payment, edges }, null, 2));
  }

  return (
    <main className="h6s-diagram-demo">
      <header className="diagram-intro">
        <h1>Flowchart playground</h1>
        <p>Edit the payment flow once and see the same layout rendered in SVG and HTML.</p>
      </header>
      <div className="diagram-workspace">
        <section className="diagram-panel diagram-editor" aria-labelledby={editorId}>
          <label id={editorId} htmlFor={`${editorId}-input`}>
            Flowchart JSON
          </label>
          <textarea
            id={`${editorId}-input`}
            value={text}
            onChange={(event) => updateText(event.currentTarget.value)}
            aria-invalid={errors.length > 0}
            aria-describedby={diagnosticsId}
            spellCheck={false}
          />
          <div className="diagram-actions">
            <button type="button" onClick={loadBrokenEdge}>
              Load broken edge
            </button>
            <button type="button" onClick={() => updateText(source)}>
              Reset JSON
            </button>
          </div>
          <div id={diagnosticsId} className="diagram-diagnostics" aria-live="polite">
            {errors.length === 0 ? (
              <p>
                Valid · {layout.nodes.length} nodes, {layout.edges.length} edges
              </p>
            ) : (
              <>
                <p>Showing the last valid diagram.</p>
                <ul>
                  {errors.map(({ code, path, message }) => (
                    <li key={JSON.stringify([code, path, message])}>
                      <code>{path}</code> · {code}
                      <br />
                      {message}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </section>
        <section className="diagram-panel diagram-svg-panel" aria-label="SVG preview">
          <h2>SVG shapes</h2>
          <div className="diagram-preview">
            {layout.nodes.length === 0 ? <p>No nodes</p> : <SvgPreview layout={layout} />}
          </div>
        </section>
        <section className="diagram-panel diagram-html-panel" aria-label="HTML preview">
          <h2>HTML cards</h2>
          <div className="diagram-preview">
            {layout.nodes.length === 0 ? <p>No nodes</p> : <HtmlPreview layout={layout} />}
          </div>
        </section>
      </div>
    </main>
  );
}

export const AiStreaming = { name: "AI Streaming", render: () => <StreamingPlayground /> };
