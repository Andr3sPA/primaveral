export const WHATSAPP_CHAT_URL =
  "https://api.whatsapp.com/message/L4SSJI6CVEXJL1?autoload=1&app_absent=0";

export function createShippingQuoteSupportWhatsAppUrl({
  municipality,
  department,
}: {
  municipality: string;
  department: string;
}) {
  const clean = (value: string) => value.replace(/[\r\n\t]+/g, " ").trim();
  const details = [
    "Hola, no pude calcular el costo de envío de mi pedido en Primaveral.",
    `Municipio: ${clean(municipality)}`,
    `Departamento: ${clean(department)}`,
    "¿Me ayudan a confirmar el valor antes de pagar?",
  ].join("\n");
  const url = new URL(WHATSAPP_CHAT_URL);
  url.searchParams.set("text", details);
  return url.toString();
}

export function createAvailabilityWhatsAppUrl({
  productName,
  productUrl,
  size,
  color,
}: {
  productName: string;
  productUrl: string;
  size?: string;
  color?: string;
}) {
  const details = [
    `Hola, quisiera confirmar la disponibilidad de ${productName}.`,
    size ? `Talla: ${size}.` : "",
    color ? `Color: ${color}.` : "",
    `Producto: ${productUrl}`,
  ]
    .filter(Boolean)
    .join("\n");
  const url = new URL(WHATSAPP_CHAT_URL);
  url.searchParams.set("text", details);
  return url.toString();
}

export function createProductInquiryWhatsAppUrl({
  productName,
  productUrl,
}: {
  productName: string;
  productUrl: string;
}) {
  const clean = (value: string) => value.replace(/[\r\n\t]+/g, " ").trim();
  const details = [
    `Hola, quisiera consultar el precio y la disponibilidad de ${clean(productName)}.`,
    `Producto: ${productUrl}`,
  ].join("\n");
  const url = new URL(WHATSAPP_CHAT_URL);
  url.searchParams.set("text", details);
  return url.toString();
}

export function createOrderSupportWhatsAppUrl({
  orderId,
  createdAt,
  status,
  items,
  total,
}: {
  orderId: string;
  createdAt: Date;
  status: string;
  items: { name: string; quantity: number }[];
  total: string;
}) {
  const clean = (value: string) => value.replace(/[\r\n\t]+/g, " ").trim();
  const details = [
    "Hola, necesito ayuda con un pedido realizado en Primaveral.",
    `Pedido: #${clean(orderId)}.`,
    `Fecha: ${createdAt.toLocaleDateString("es-CO", {
      dateStyle: "medium",
    })}.`,
    `Estado: ${clean(status)}.`,
    "Productos:",
    ...items.map(
      (item) => `- ${clean(item.name)} (cantidad: ${item.quantity})`,
    ),
    `Total: ${clean(total)}.`,
    "¿Me pueden ayudar, por favor?",
  ].join("\n");
  const url = new URL(WHATSAPP_CHAT_URL);
  url.searchParams.set("text", details);
  return url.toString();
}
