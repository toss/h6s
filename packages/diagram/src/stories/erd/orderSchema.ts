import type { ErdCommand, ErdDocument } from "../../index";

export const orderSchema: ErdDocument = {
  kind: "erd",
  version: 1,
  tables: [
    {
      id: "orders",
      name: "orders",
      columns: [
        { id: "id", name: "id", dataType: "uuid", primaryKey: true },
        { id: "status", name: "status", dataType: "text" },
      ],
    },
    {
      id: "products",
      name: "products",
      columns: [
        { id: "id", name: "id", dataType: "uuid", primaryKey: true },
        { id: "title", name: "title", dataType: "text" },
        { id: "price", name: "price", dataType: "decimal" },
      ],
    },
    {
      id: "order_items",
      name: "order_items",
      columns: [
        { id: "id", name: "id", dataType: "uuid", primaryKey: true },
        { id: "order_id", name: "order_id", dataType: "uuid" },
        { id: "product_id", name: "product_id", dataType: "uuid" },
        { id: "quantity", name: "quantity", dataType: "integer" },
      ],
    },
  ],
  relations: [
    {
      id: "item-order",
      source: { tableId: "order_items", columnId: "order_id" },
      target: { tableId: "orders", columnId: "id" },
      cardinality: "many-to-one",
    },
    {
      id: "item-product",
      source: { tableId: "order_items", columnId: "product_id" },
      target: { tableId: "products", columnId: "id" },
      cardinality: "many-to-one",
    },
  ],
};

export const customerMigration: readonly ErdCommand[] = [
  {
    type: "addTable",
    table: {
      id: "customers",
      name: "customers",
      columns: [
        { id: "id", name: "id", dataType: "uuid", primaryKey: true },
        { id: "email", name: "email", dataType: "text" },
      ],
    },
  },
  {
    type: "addColumn",
    tableId: "orders",
    column: { id: "customer_id", name: "customer_id", dataType: "uuid", nullable: true },
  },
  {
    type: "addRelation",
    relation: {
      id: "order-customer",
      source: { tableId: "orders", columnId: "customer_id" },
      target: { tableId: "customers", columnId: "id" },
      cardinality: "many-to-one",
    },
  },
];
