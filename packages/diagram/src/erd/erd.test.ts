import { describe, expect, it } from "vitest";
import {
  type ErdCommand,
  type ErdDocument,
  createDiagram,
  layoutDiagram,
  replayDiagram,
  validateDiagram,
} from "../index";

const initial: ErdDocument = {
  kind: "erd",
  version: 1,
  tables: [
    { id: "orders", name: "orders", columns: [{ id: "id", name: "id", dataType: "uuid", primaryKey: true }] },
    { id: "customers", name: "customers", columns: [{ id: "id", name: "id", dataType: "uuid", primaryKey: true }] },
  ],
  relations: [],
};

const relation = {
  id: "order-customer",
  source: { tableId: "orders", columnId: "customer_id" },
  target: { tableId: "customers", columnId: "id" },
  cardinality: "many-to-one",
} as const;

const migration: readonly ErdCommand[] = [
  { type: "addRelation", relation },
  { type: "addColumn", tableId: "orders", column: { id: "customer_id", name: "customer_id", dataType: "uuid" } },
];

describe("ERD", () => {
  it("keeps self-references outside the table and connects the correct field rows", () => {
    const document: ErdDocument = {
      kind: "erd",
      version: 1,
      tables: [
        {
          id: "employee",
          name: "employee",
          columns: [
            { id: "id", name: "id", dataType: "uuid", primaryKey: true },
            { id: "manager_id", name: "manager_id", dataType: "uuid", nullable: true },
          ],
        },
      ],
      relations: [
        {
          id: "manager",
          source: { tableId: "employee", columnId: "manager_id" },
          target: { tableId: "employee", columnId: "id" },
          cardinality: "many-to-one",
        },
        {
          id: "same-column",
          source: { tableId: "employee", columnId: "id" },
          target: { tableId: "employee", columnId: "id" },
          cardinality: "one-to-one",
        },
      ],
    };
    const {
      width,
      height,
      tables: [table],
      relations: [manager, sameColumn],
    } = createDiagram(document).getSnapshot().layout;
    const right = table.x + table.width;
    const [id, managerId] = table.columns;

    expect(manager.points[0]).toEqual({ x: right, y: managerId.y + managerId.height / 2 });
    expect(manager.points.at(-1)).toEqual({ x: right, y: id.y + id.height / 2 });
    expect(sameColumn.points[0]).toEqual(sameColumn.points.at(-1));
    expect(sameColumn.points.length).toBeGreaterThan(4);
    expect(manager.points[1].x).not.toBe(sameColumn.points[1].x);
    for (const { points } of [manager, sameColumn]) {
      expect(points.every(({ x, y }) => x >= right && x <= width && y >= 0 && y <= height)).toBe(true);
    }
  });

  it("rejects a missing column and a non-PK target", () => {
    expect(validateDiagram({ ...initial, relations: [relation] })).toMatchObject({
      ok: false,
      diagnostics: [{ code: "UNKNOWN_COLUMN", path: ["relations", 0, "source", "columnId"] }],
    });

    const tables = initial.tables.map((table) => ({ ...table, columns: [{ ...table.columns[0], primaryKey: false }] }));
    expect(
      validateDiagram({
        ...initial,
        tables,
        relations: [{ ...relation, source: { tableId: "orders", columnId: "id" } }],
      }),
    ).toMatchObject({
      ok: false,
      diagnostics: [{ code: "INVALID_RELATION_TARGET", path: ["relations", 0, "target", "columnId"] }],
    });
  });

  it("rolls back invalid edits and replays an accepted migration alongside a rename", () => {
    const store = createDiagram(initial);
    const before = store.getSnapshot();

    expect(store.dispatch([migration[0]])).toMatchObject({
      ok: false,
      diagnostics: [{ code: "UNKNOWN_COLUMN", path: ["commands", 0, "relation", "source", "columnId"] }],
    });
    expect(store.getSnapshot()).toBe(before);
    expect(
      store.dispatch([{ type: "addNode", node: { id: "wrong", kind: "start", label: "Wrong kind" } }]),
    ).toMatchObject({ ok: false });

    expect(store.dispatch([{ type: "renameTable", tableId: "orders", name: "purchases" }]).ok).toBe(true);
    expect(store.dispatch(migration, "system").ok).toBe(true);
    const snapshot = store.getSnapshot();
    expect(snapshot.revision).toBe(2);
    expect(snapshot.document.tables[0].name).toBe("purchases");
    expect(snapshot.document.relations).toEqual([relation]);
    expect(replayDiagram(initial, JSON.parse(JSON.stringify(snapshot.events)))).toEqual({
      ok: true,
      revision: 2,
      document: snapshot.document,
    });
  });

  it("anchors relationship paths to the field rows and keeps points within the view", () => {
    const store = createDiagram(initial, { tableWidth: 240, headerHeight: 42, rowHeight: 34 });
    expect(store.dispatch(migration).ok).toBe(true);
    const { layout, document } = store.getSnapshot();
    const [orders, customers] = layout.tables;
    const points = layout.relations[0].points;
    const source = points[0];
    const target = points[points.length - 1];

    expect(orders.width).toBe(240);
    expect(orders.columns[1].height).toBe(34);
    expect(source).toEqual({ x: orders.x + orders.width, y: orders.columns[1].y + 17 });
    expect(target).toEqual({ x: customers.x, y: customers.columns[0].y + 17 });
    expect(points.every(({ x, y }) => x >= 0 && x <= layout.width && y >= 0 && y <= layout.height)).toBe(true);
    expect(layoutDiagram(document, { tableWidth: 240, headerHeight: 42, rowHeight: 34 })).toEqual(layout);
  });
});
