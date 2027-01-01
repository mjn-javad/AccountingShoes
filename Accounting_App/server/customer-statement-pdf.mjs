import { existsSync } from "node:fs";
import PDFDocument from "pdfkit";

const money = (amount) => `${amount.toLocaleString("en-US", { maximumFractionDigits: 2 })} AED`;
const signed = (amount) => amount > 0 ? `+${money(amount)}` : money(amount);
const formatDate = (day) => day.split("-").reverse().join("-");
const itemLabel = (item = {}) =>
  `Code ${item.code || "-"}  /  Color ${item.color || "-"}  /  Size ${item.size || "-"}`;

export function createStatementPdf(statement, from, to) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 36 });
    const chunks = [];
    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    const font = ["C:/Windows/Fonts/arial.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"].find(existsSync);
    if (font) doc.font(font);
    const left = 36;
    const width = doc.page.width - 72;
    const columns = [86, width - 180, 94];
    const options = (index) => ({ width: columns[index] - 12, align: index === 2 ? "right" : "left" });
    const bottom = () => doc.page.height - 36;
    const drawRow = (cells, y, header = false) => {
      doc.fontSize(9);
      const height = Math.max(...cells.map((text, index) => doc.heightOfString(text, options(index)))) + 12;
      if (header) doc.rect(left, y, width, height).fill("#eff2f5");
      doc.fillColor("#17202a");
      let x = left;
      for (const [index, text] of cells.entries()) {
        doc.text(text, x + 6, y + 6, options(index));
        x += columns[index];
      }
      doc.moveTo(left, y + height).lineTo(left + width, y + height).strokeColor("#e1e5e9").stroke();
      return y + height;
    };
    doc.fontSize(18).text("CUSTOMER STATEMENT", left, 36);
    doc.fontSize(12).text(statement.customer.name);
    doc.fontSize(9).text(`${from ? formatDate(from) : "All dates"} to ${to ? formatDate(to) : "Latest activity"}`);
    let y = drawRow(["Date", "Activity", "Amount"], doc.y + 12, true);
    const append = (day, label, amount) => {
      const cells = [formatDate(day), label, money(amount / 100)];
      doc.fontSize(9);
      const height = Math.max(...cells.map((text, index) => doc.heightOfString(text, options(index)))) + 12;
      if (y + height > bottom() - 6) {
        doc.addPage();
        y = drawRow(["Date", "Activity", "Amount"], 36, true);
      }
      y = drawRow(cells, y);
    };
    for (const event of statement.activity) {
      if (event.kind === "sale") {
        for (const item of event.items) append(event.day, `${itemLabel(item)}${item.qty > 1 ? ` x ${item.qty}` : ""}`, Math.round(item.price * item.qty * 100));
        if (!event.items.length) append(event.day, "Goods taken", event.amount);
      } else if (event.kind === "return") {
        append(event.day, `Returned: ${event.item ? itemLabel(event.item) : "Item"}${event.qty > 1 ? ` x ${event.qty}` : ""}`, -event.amount);
      } else {
        append(event.day, "Payment received", -event.amount);
      }
    }
    if (y + 116 > bottom()) { doc.addPage(); y = 36; }
    else y += 15;
    const totals = [
      ...(from ? [["Opening balance", signed(statement.opening)]] : []),
      ["Net goods", money(statement.goods)],
      ["Payments received", money(statement.payments)],
      ["Balance due", signed(statement.balance)],
    ];
    for (const [label, value] of totals) y = drawRow(["", label, value], y);
    doc.fontSize(8).text("+ Customer owes the store / - Store owes the customer", left, y + 8);
    doc.end();
  });
}
