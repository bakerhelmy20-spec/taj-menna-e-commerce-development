import JsBarcode from "jsbarcode";

export type ShareInvoiceInput = {
  store: string;
  number: string;
  date: string;
  status: string;
  payment: string;
  lines: string[];
  summary: string[];
  customerPhone?: string;
};

export async function shareInvoice(input: ShareInvoiceInput) {
  const canvas = document.createElement("canvas");
  const width = 900;
  const padding = 72;
  const lineHeight = 34;
  const barcodeWidth = 360;
  const barcodeHeight = 100;
  const height = 250 + (input.lines.length + input.summary.length) * lineHeight + barcodeHeight + 44;
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Could not create invoice image.");
  context.fillStyle = "#eee7df";
  context.fillRect(0, 0, width, height);
  context.fillStyle = "#fffdf9";
  context.fillRect(padding / 2, 20, width - padding, height - 40);
  context.strokeStyle = "#d9cec4";
  context.strokeRect(padding / 2, 20, width - padding, height - 40);
  context.fillStyle = "#3e322b";
  context.textAlign = "center";
  context.font = "bold 30px Arial";
  context.fillText(input.store, width / 2, 62);
  context.font = "20px Arial";
  context.fillText(`Invoice ${input.number}`, width / 2, 96);
  const rtl = /[\u0600-\u06ff]/.test(input.store + input.status + input.payment);
  const left = padding;
  const right = width - padding;
  const drawRow = (label: string, value: string, rowY: number) => {
    context.textAlign = rtl ? "right" : "left";
    context.fillText(label, rtl ? right : left, rowY);
    context.textAlign = rtl ? "left" : "right";
    context.fillText(value.slice(0, 64), rtl ? left : right, rowY);
  };
  context.font = "18px Arial";
  drawRow("Date", input.date, 142);
  drawRow("Status / Payment", `${input.status} · ${input.payment}`, 176);
  let y = 226;
  context.font = "20px Arial";
  for (const line of input.lines) {
    const separator = line.indexOf(":");
    drawRow(separator > 0 ? line.slice(0, separator) : "Item", separator > 0 ? line.slice(separator + 1).trim() : line, y);
    y += lineHeight;
  }
  context.strokeStyle = "#d9cec4";
  context.beginPath(); context.moveTo(left, y); context.lineTo(right, y); context.stroke();
  y += 38;
  for (const line of input.summary) {
    const separator = line.indexOf(":");
    drawRow(separator > 0 ? line.slice(0, separator) : "Total", separator > 0 ? line.slice(separator + 1).trim() : line, y);
    y += lineHeight;
  }
  y += 24;
  const barcodeSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  JsBarcode(barcodeSvg, input.number, { format: "CODE128", displayValue: true, height: 74, margin: 0, width: 2 });
  const barcodeImage = new Image();
  barcodeImage.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(barcodeSvg))}`;
  await new Promise<void>((resolve, reject) => { barcodeImage.onload = () => resolve(); barcodeImage.onerror = () => reject(new Error("Could not draw invoice barcode.")); });
  context.drawImage(barcodeImage, (width - barcodeWidth) / 2, y, barcodeWidth, barcodeHeight);
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((value) => value ? resolve(value) : reject(new Error("Could not export invoice image.")), "image/png"));
  const file = new File([blob], `invoice-${input.number}.png`, { type: "image/png" });
  if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: `Invoice ${input.number}`, text: `Invoice ${input.number}` }); return; }
  const url = URL.createObjectURL(blob); const link = document.createElement("a"); link.href = url; link.download = file.name; link.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  const phone = input.customerPhone?.replace(/\D/g, "");
  if (phone) window.open(`https://wa.me/${phone.replace(/^0/, "20")}?text=${encodeURIComponent(`Invoice ${input.number} is attached.`)}`, "_blank", "noopener,noreferrer");
}
