/**
 * Example architecture: Online Store Entity-Relationship Model (database domain).
 */
import { Diagram } from "../../src/diagram.js";
import type { Shape } from "../../src/elements.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const ROW = 18.0; // height of one column row
const HEAD = 34.0; // room for the table name at the top of the box
const W = 222.0;
const TABLE = new Style({ fontSize: 14 });
const LINE = { routing: "orthogonal", width: 1.3, head: "none", arrowHead: false };

type Col = [string, string, string];
// name -> (x, y, columns); columns are (name, type, key)
const TABLES: Record<string, [number, number, Col[]]> = {
  customers: [60, 90, [
    ["customer_id", "bigint", "PK"], ["email", "varchar(255)", "UQ"],
    ["full_name", "varchar(120)", ""], ["created_at", "timestamptz", ""],
  ]],
  orders: [400, 72, [
    ["order_id", "bigint", "PK"], ["customer_id", "bigint", "FK"],
    ["status", "order_status", ""], ["placed_at", "timestamptz", ""],
    ["total_cents", "integer", ""],
  ]],
  order_items: [740, 72, [
    ["order_id", "bigint", "PK FK"], ["line_no", "smallint", "PK"],
    ["product_id", "bigint", "FK"], ["quantity", "integer", ""],
    ["unit_cents", "integer", ""],
  ]],
  addresses: [60, 330, [
    ["address_id", "bigint", "PK"], ["customer_id", "bigint", "FK"],
    ["line1", "varchar(200)", ""], ["postcode", "varchar(16)", ""],
  ]],
  products: [740, 330, [
    ["product_id", "bigint", "PK"], ["sku", "varchar(32)", "UQ"],
    ["title", "varchar(200)", ""], ["price_cents", "integer", ""],
  ]],
};

/** Where a column's row sits along the side of its table, top to bottom. */
function rowFraction(table: string, column: string): number {
  const columns = TABLES[table]![2];
  const index = columns.map((c) => c[0]).indexOf(column);
  const height = HEAD + ROW * columns.length + 10;
  return (HEAD + ROW * index + ROW / 2 + 4) / height;
}

export function diagram(): Diagram {
  return Diagram.run("Online Store Entity-Relationship Model", { theme: "iiot_light" }, (diag) => {
    const boxes: Record<string, Shape> = {};
    for (const [name, [x, y, columns]] of Object.entries(TABLES)) {
      const height = HEAD + ROW * columns.length + 10;
      const box = diag
        .shape(`**${name}**`, { width: W, height, labelPosition: "top", style: TABLE, fitLabel: false, id: `tbl_${name}` })
        .at(x, y);
      const keys = columns.map(([, , k]) => (k.startsWith("PK") ? `**${k}**` : k ? `*${k}*` : " ")).join("\n");
      const names = columns.map(([c]) => c).join("\n");
      const types = columns.map(([, t]) => t).join("\n");
      const style = { size: 12, lineHeight: ROW / 12 };
      diag.text(keys, style).inside(box, "top_left", 10, HEAD);
      diag.text(names, style).inside(box, "top_left", 56, HEAD);
      diag.text(types, { color: "#5A6478", ...style }).inside(box, "top_left", 138, HEAD);
      boxes[name] = box;
    }
    const [cust, orders, items] = [boxes["customers"]!, boxes["orders"]!, boxes["order_items"]!];
    const [addr, prod] = [boxes["addresses"]!, boxes["products"]!];

    const card = (text: string, x: number, y: number, anchor: string): void => {
      diag.text(`**${text}**`, { size: 12, color: "#B03A2E" }).at(x, y, anchor);
    };

    const note = (text: string, x: number, y: number, anchor: string): void => {
      diag.text(`*${text}*`, { size: 12, color: "#5A6478" }).at(x, y, anchor);
    };

    const rowY = (table: string, column: string): number => {
      const [, y, columns] = TABLES[table]!;
      return y + (HEAD + ROW * columns.length + 10) * rowFraction(table, column);
    };

    // customers 1 -- 0..N orders, joined on orders.customer_id
    diag.connect(
      cust.anchor("right", rowFraction("customers", "customer_id")),
      orders.anchor("left", rowFraction("orders", "customer_id")),
      LINE,
    );
    let y = rowY("orders", "customer_id");
    card("1", 288, y - 3, "bottom_left");
    card("0..N", 394, y - 3, "bottom_right");
    note("places", 341, y + 4, "top_center");

    // orders 1 -- 1..N order_items, joined on order_items.order_id
    diag.connect(
      orders.anchor("right", rowFraction("orders", "order_id")),
      items.anchor("left", rowFraction("order_items", "order_id")),
      LINE,
    );
    y = rowY("order_items", "order_id");
    card("1", 628, y - 3, "bottom_left");
    card("1..N", 734, y - 3, "bottom_right");
    note("contains", 681, y + 4, "top_center");

    // products 1 -- 0..N order_items, joined on order_items.product_id
    diag.connect(items.anchor("bottom", 0.5), prod.anchor("top", 0.5), LINE);
    let bottom = 72 + HEAD + ROW * 5 + 10;
    card("0..N", 862, bottom + 6, "top_left");
    card("1", 862, 324, "bottom_left");
    note("sold as", 849, (bottom + 330) / 2, "right_center");

    // customers 1 -- 0..N addresses, joined on addresses.customer_id
    diag.connect(cust.anchor("bottom", 0.5), addr.anchor("top", 0.5), LINE);
    bottom = 90 + HEAD + ROW * 4 + 10;
    card("1", 182, bottom + 6, "top_left");
    card("0..N", 182, 324, "bottom_left");
    note("ships to", 169, (bottom + 330) / 2, "right_center");

    diag
      .text(
        "**PK** primary key    *FK* foreign key    *UQ* unique\n" +
          "Read each end: one customer places 0..N orders;\n" +
          "every order contains at least one item.",
        { size: 12, color: "#5A6478", lineHeight: 1.4 },
      )
      .at(345, 300);
  });
}

runIfMain(import.meta.url, diagram);
