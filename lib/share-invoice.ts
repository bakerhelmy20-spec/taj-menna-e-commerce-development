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
  const lineHeight = 34;
  const height = Math.max(760, 360 + (input.lines.length + input.summary.length) * lineHeight);
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Could not create invoice image.");
  context.fillStyle = "#fffdf9";
  context.fillRect(0, 0, width, height);
  context.fillStyle = "#3e322b";
  context.textAlign = "center";
  context.font = "bold 30px Arial";
  context.fillText(input.store, width / 2, 48);
  context.font = "20px Arial";
  context.fillText(`Invoice ${input.number}`, width / 2, 82);
  context.textAlign = "left";
  context.font = "18px Arial";
  context.fillText(`Date: ${input.date}`, 48, 128);
  context.fillText(`Status: ${input.status} · Payment: ${input.payment}`, 48, 158);
  let y = 210;
  context.font = "20px Arial";
  for (const line of input.lines) {
    context.fillText(line.slice(0, 72), 48, y);
    y += lineHeight;
  }
  context.strokeStyle = "#d9cec4";
  context.beginPath(); context.moveTo(48, y); context.lineTo(width - 48, y); context.stroke();
  y += 38;
  for (const line of input.summary) { context.fillText(line, 48, y); y += lineHeight; }
  y += 24;
  const barcodeSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  JsBarcode(barcodeSvg, input.number, { format: "CODE128", displayValue: true, height: 74, margin: 0, width: 2 });
  const barcodeImage = new Image();
  barcodeImage.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(barcodeSvg))}`;
  await new Promise<void>((resolve, reject) => { barcodeImage.onload = () => resolve(); barcodeImage.onerror = () => reject(new Error("Could not draw invoice barcode.")); });
  context.drawImage(barcodeImage, 48, y, 360, 100);
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((value) => value ? resolve(value) : reject(new Error("Could not export invoice image.")), "image/png"));
  const file = new File([blob], `invoice-${input.number}.png`, { type: "image/png" });
  if (navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file], title: `Invoice ${input.number}`, text: `Invoice ${input.number}` });
    return;
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a"); link.href = url; link.download = file.name; link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  const phone = input.customerPhone?.replace(/\D/g, "");
  if (phone) window.open(`https://wa.me/${phone.replace(/^0/, "20")}?text=${encodeURIComponent(`Invoice ${input.number} is attached.`)}`, "_blank", "noopener,noreferrer");
}
