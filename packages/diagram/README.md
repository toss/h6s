# @h6s/diagram

An experimental, private workspace package for headless diagrams. It supports versioned flowchart, entity-relationship (ERD), and sequence documents. The caller owns the JSON document and its UI. The core validates input and returns layout geometry to render in the caller's components.

```ts
import { layoutDiagram, validateDiagram } from '@h6s/diagram';

const result = validateDiagram({
  kind: 'flowchart',
  version: 1,
  nodes: [
    { id: 'checkout', kind: 'start', label: 'Checkout' },
    { id: 'approved', kind: 'decision', label: 'Approved?' },
  ],
  edges: [{ id: 'check', source: 'checkout', target: 'approved' }],
});

if (result.ok) {
  const preview = layoutDiagram(result.document, {
    nodeSize: () => ({ width: 156, height: 64 }),
  });
  console.log(preview);
} else {
  console.log(result.diagnostics);
}
```

- `flowchartJsonSchema` describes the JSON shape for structured generation and editor tooling. `validateDiagram` also checks duplicate IDs and edge references, returning a code and field path for each error.
- `layoutDiagram` takes a validated document and returns dimensions, top-left node coordinates, edge polylines, and label positions. Use `nodeSize` and `edgeLabelSize` to supply sizes for your renderer. The same sizing inputs can be used on the server and in the browser.
- Version 1 supports up to 100 nodes and 200 edges, with directed edges, branching, cycles, and optional edge labels.

Run `pnpm storybook` from the repository root and open **Diagram → Flowchart → Json Playground**. Edit a node label or add a branch to update the SVG and HTML previews together. **Load broken edge** shows an invalid target and its field path while retaining the last valid preview. **Reset JSON** restores the payment-flow example.

## React and command transactions

Create one store per diagram. React reads the same store that event handlers and incoming streams update.

```tsx
import { createDiagram, replayDiagram, type DiagramStore } from '@h6s/diagram';
import { useDiagram } from '@h6s/diagram/react';

const initial = { kind: 'flowchart', version: 1, nodes: [], edges: [] } as const;
const diagram = createDiagram(initial);

function Checkout({ store }: { store: DiagramStore }) {
  const { layout, revision } = useDiagram(store);
  return <Flowchart layout={layout} revision={revision} />;
}

diagram.dispatch([
  { type: 'addNode', node: { id: 'checkout', kind: 'start', label: 'Checkout' } },
], 'ai');
diagram.dispatch([{ type: 'renameNode', id: 'checkout', label: 'Begin payment' }]);

const restored = replayDiagram(initial, diagram.getSnapshot().events);
```

`applyTransaction(document, commands)` validates a batch without a store. `diagramCommandsJsonSchema` describes the command array for structured generation. `dispatch` validates and applies a batch atomically to the current document. Each successful batch creates one event with its source and sequential revision. Failed batches return diagnostics without changing the snapshot or adding an event. For an edge whose endpoint is missing, the diagnostic identifies the command and endpoint.

Save the starting document and confirmed events together. `replayDiagram` accepts deserialized JSON and checks event versions, order, and commands while reconstructing the document. Layout is derived again when the document is displayed. The store keeps its log in memory, and the application decides where to persist it.

Layout callbacks run inside the transaction. A nested `dispatch()` from a sizing callback returns `TRANSACTION_IN_PROGRESS`. Subscribers run after the new snapshot is committed and can dispatch a follow-up transaction.

In **Diagram → Flowchart → AI Streaming**, select **Generate flowchart**. The simulated response pauses before delivering branches so you can edit the checkout label. Select **Rename node**, then **Continue AI**. Expand the confirmed transactions to inspect the interleaved AI and user commands. Select **Restore from log** to render a second diagram using the starting document and serialized event log.

## Entity-relationship diagrams

Use `kind: 'erd'` with `tables` and `relations`. Each table has typed columns, and each relation identifies its endpoints by `{ tableId, columnId }`. The source is the foreign-key column and the target is a primary-key column. Version 1 covers single-column relationships (`many-to-one` or `one-to-one`).

`validateDiagram`, `layoutDiagram`, `createDiagram`, `useDiagram`, and `replayDiagram` use the same contracts for ERDs. An ERD layout returns table boxes, column row positions, and relation paths anchored to the fields. A self-reference connects its columns along the outside of the table. The layout options are `tableWidth`, `headerHeight`, and `rowHeight`. `erdJsonSchema` and `erdCommandsJsonSchema` describe ERD documents and commands for structured generation.

In **Diagram → ERD → Schema Evolution**, rename `orders`, apply **Add customer relationship**, and choose **Restore from log**. The migration commits `addTable`, `addColumn`, and `addRelation` together, so the live diagram and the restored diagram both keep the rename and show the new foreign key.

## Sequence diagrams

Use `kind: 'sequence'` with ordered `participants` and `messages`. The participant array sets the left-to-right order, and the message array sets the top-to-bottom order. Each message has `{ id, from, to, kind, label }`, where `from` and `to` are participant IDs and `kind` is `request` or `response`. A message can point back to its own participant.

Use `addParticipant` and `addMessage` in the same `dispatch()` pipeline. Complete batches are validated and applied atomically, and `replayDiagram` restores the original message order. The headless layout returns participant boxes, lifelines, and ordered message paths and label positions. Appending messages extends the lifelines without moving earlier messages. `sequenceJsonSchema` and `sequenceCommandsJsonSchema` describe the JSON contracts.

In **Diagram → Sequence → Request Response Stream**, select **Start stream**. The simulated checkout sends a request to the API, the API calls the payment service, and responses return in order. Each complete command array is committed as one transaction and appears in the log. The example uses solid arrows for requests and dashed arrows for responses.
