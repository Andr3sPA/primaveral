"use client";

import { useState } from "react";
import { ArrowRight, Check, Heart, MessageCircle, Truck } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import ImageViewer from "@/components/menu-item/image-viewer-basic";
import { useCart } from "@/contexts/CartContext";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import { getProductImages } from "@/lib/product-images";
import {
  createAvailabilityWhatsAppUrl,
  createProductInquiryWhatsAppUrl,
  WHATSAPP_CHAT_URL,
} from "@/lib/social-links";

interface MenuItemDetailsProps {
  id: string;
  imageUrl?: string;
  images?: string[];
  title?: string;
  description?: string;
  inStock?: boolean;
  stockCount?: number;
  price?: number | null;
  prefix?: string;
  category?: string;
  sizes?: string[];
  colors?: string[];
  fulfillmentType?: "READY_TO_SHIP" | "SOURCED_TO_ORDER";
  leadTimeDays?: number;
  requiresAvailabilityConfirmation?: boolean;
}

function MenuItemDetails({
  id,
  description,
  imageUrl,
  images = [],
  inStock,
  prefix = "$",
  price,
  title = "Prenda",
  category = "Colección",
  sizes = [],
  colors = [],
  stockCount = 0,
  fulfillmentType = "READY_TO_SHIP",
  leadTimeDays = 0,
  requiresAvailabilityConfirmation = false,
}: MenuItemDetailsProps) {
  const hasPrice = typeof price === "number" && price > 0;
  const { addItem } = useCart();
  const router = useRouter();
  const [selectedSize, setSelectedSize] = useState(sizes[0] ?? "");
  const [selectedColor, setSelectedColor] = useState(colors[0] ?? "");
  const productImages = getProductImages(imageUrl ?? null, images);
  const [selectedImage, setSelectedImage] = useState(
    productImages[0] ?? imageUrl ?? "",
  );
  const [isFavorite, setIsFavorite] = useState(false);

  const handleAdd = (goToCheckout = false) => {
    if (!inStock || typeof price !== "number" || price <= 0) return;
    if (sizes.length && !selectedSize) {
      toast.error("Elige una talla para continuar");
      return;
    }
    if (colors.length && !selectedColor) {
      toast.error("Elige un color para continuar");
      return;
    }

    addItem({
      id,
      title,
      description,
      imageUrl: imageUrl ?? "",
      prefix,
      price,
      size: selectedSize || undefined,
      color: selectedColor || undefined,
      fulfillmentType,
      leadTimeDays,
    });
    toast.success(`${title} se añadió a tu bolsa`);
    if (goToCheckout) router.push("/checkout");
  };

  return (
    <main className="mx-auto w-full max-w-7xl min-w-0 px-4 py-8 sm:px-6 lg:px-10 lg:py-14">
      <div className="text-muted-foreground mb-8 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        <button onClick={() => router.back()} className="hover:text-foreground">
          Colección
        </button>
        <span>/</span>
        <span className="min-w-0 break-words">{category}</span>
        <span>/</span>
        <span className="text-foreground min-w-0 break-words">{title}</span>
      </div>
      <div className="grid min-w-0 gap-8 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] lg:gap-14">
        <div className="relative min-w-0">
          <div className="border-primary/40 absolute -top-5 -left-5 hidden h-24 w-24 rounded-full border border-dashed lg:block" />
          <div className="bg-secondary relative overflow-hidden rounded-[2rem] p-3 sm:p-5">
            <div className="stitch-border overflow-hidden rounded-[1.5rem] bg-[#d8c6b5]">
              <ImageViewer
                imageUrl={selectedImage}
                imageTitle={title}
                classNameThumbnailViewer="aspect-[4/5] w-full object-cover"
                className="w-full"
              />
            </div>
          </div>
          {productImages.length > 1 && (
            <div
              className="mt-3 flex flex-wrap gap-3 pb-2"
              role="group"
              aria-label="Fotos del producto"
            >
              {productImages.map((image, index) => (
                <button
                  key={`${image}-${index}`}
                  type="button"
                  aria-label={`Ver foto ${index + 1} de ${productImages.length}`}
                  aria-pressed={selectedImage === image}
                  onClick={() => setSelectedImage(image)}
                  className={cn(
                    "relative h-20 w-16 shrink-0 overflow-hidden rounded-lg border-2 sm:h-24 sm:w-20",
                    selectedImage === image
                      ? "border-primary"
                      : "border-transparent",
                  )}
                >
                  <Image
                    src={image}
                    alt=""
                    fill
                    sizes="80px"
                    className="object-cover"
                  />
                </button>
              ))}
            </div>
          )}
          <div className="text-muted-foreground mt-4 flex items-center gap-3 text-xs tracking-[0.16em] uppercase">
            <span className="thread-line flex-1" />
            Hecho con calma
            <span className="thread-line flex-1" />
          </div>
        </div>

        <Card className="border-primary/15 bg-card/85 min-w-0 rounded-[1.75rem] shadow-none">
          <CardContent className="p-4 sm:p-6 lg:p-9">
            <div className="flex min-w-0 items-start justify-between gap-4 sm:gap-5">
              <div className="min-w-0">
                <Badge
                  variant="outline"
                  className="border-primary/25 text-primary mb-4 rounded-full"
                >
                  {category}
                </Badge>
                <h1 className="font-display text-primary text-3xl leading-[0.98] font-semibold tracking-tight break-words sm:text-5xl sm:leading-[0.95] lg:text-6xl">
                  {title}
                </h1>
              </div>
              <button
                onClick={() => setIsFavorite((value) => !value)}
                className="border-border hover:bg-secondary rounded-full border p-3 transition"
                aria-label="Guardar producto"
              >
                <Heart
                  className={cn(
                    "h-5 w-5",
                    isFavorite && "fill-primary text-primary",
                  )}
                />
              </button>
            </div>
            <p className="text-muted-foreground mt-6 text-base leading-7">
              {description ??
                "Una pieza especial, pensada para acompañarte durante mucho tiempo."}
            </p>
            <div className="mt-7 flex items-end justify-between gap-4">
              <p className="font-display text-primary text-3xl font-semibold sm:text-4xl">
                {hasPrice && typeof price === "number"
                  ? `${prefix}${price.toLocaleString("es-CO")}`
                  : "Precio por consultar"}
              </p>
              <span
                className={cn(
                  "text-sm",
                  inStock ? "text-emerald-700" : "text-destructive",
                )}
              >
                {inStock ? `${stockCount} disponibles` : "Agotado"}
              </span>
            </div>
            <Separator className="my-7" />
            <div className="bg-secondary/60 border-border mb-7 rounded-2xl border p-4 text-sm">
              <p className="font-semibold">
                {fulfillmentType === "SOURCED_TO_ORDER"
                  ? "Prenda traída por encargo"
                  : "Lista para preparar"}
              </p>
              <p className="text-muted-foreground mt-1">
                {fulfillmentType === "SOURCED_TO_ORDER" && leadTimeDays > 0
                  ? `Estimamos ${leadTimeDays} ${leadTimeDays === 1 ? "día" : "días"} calendario para recibirla y dejarla lista.`
                  : fulfillmentType === "SOURCED_TO_ORDER"
                    ? "El plazo de entrega se confirmará antes de completar la compra."
                    : "La preparamos para despacho en 1 a 2 días hábiles."}
              </p>
            </div>

            {sizes.length > 0 && (
              <div className="mb-7">
                <div className="mb-3 flex items-center justify-between">
                  <p className="text-sm font-semibold">Talla</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {sizes.map((size) => (
                    <button
                      key={size}
                      onClick={() => setSelectedSize(size)}
                      aria-pressed={selectedSize === size}
                      className={cn(
                        "h-11 min-w-12 rounded-xl border px-4 text-sm transition",
                        selectedSize === size
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border hover:border-primary",
                      )}
                    >
                      {size}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {colors.length > 0 && (
              <div className="mb-7">
                <p className="mb-3 text-sm font-semibold">
                  Color{" "}
                  <span className="text-muted-foreground font-normal">
                    · {selectedColor}
                  </span>
                </p>
                <div className="flex flex-wrap gap-2">
                  {colors.map((color) => (
                    <button
                      key={color}
                      onClick={() => setSelectedColor(color)}
                      aria-pressed={selectedColor === color}
                      className={cn(
                        "min-h-11 rounded-full border px-4 py-2 text-sm transition",
                        selectedColor === color
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border hover:border-primary",
                      )}
                    >
                      {selectedColor === color && (
                        <Check className="mr-1 inline h-3.5 w-3.5" />
                      )}
                      {color}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              {!hasPrice ? (
                <div className="space-y-3 sm:col-span-2">
                  <p className="rounded-xl bg-[#f2eaf5] p-4 text-base leading-6 text-[#35203f]">
                    Consulta por WhatsApp el precio y la disponibilidad de esta
                    prenda. Te ayudaremos con gusto.
                  </p>
                  <Button
                    asChild
                    size="lg"
                    className="h-14 w-full min-w-0 rounded-full bg-[#075e54] px-3 text-center text-base leading-5 whitespace-normal text-white hover:bg-[#064e46] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#075e54]"
                  >
                    <a
                      href={WHATSAPP_CHAT_URL}
                      target="_blank"
                      rel="noreferrer"
                      onClick={(event) => {
                        event.preventDefault();
                        window.open(
                          createProductInquiryWhatsAppUrl({
                            productName: title,
                            productUrl: `${window.location.origin}/menu/${id}`,
                          }),
                          "_blank",
                          "noopener,noreferrer",
                        );
                      }}
                    >
                      <MessageCircle className="h-5 w-5" aria-hidden="true" />
                      Consultar precio y disponibilidad
                    </a>
                  </Button>
                </div>
              ) : requiresAvailabilityConfirmation ? (
                <div className="space-y-3 sm:col-span-2">
                  <p className="rounded-xl bg-[#f2eaf5] p-4 text-base leading-6 text-[#35203f]">
                    Confirma por WhatsApp que esta prenda y la opción elegida
                    estén disponibles antes de comprar.
                  </p>
                  <Button
                    asChild
                    size="lg"
                    className="h-12 w-full min-w-0 rounded-full bg-[#075e54] px-3 text-center text-base leading-5 whitespace-normal text-white hover:bg-[#064e46]"
                  >
                    <a
                      href={WHATSAPP_CHAT_URL}
                      target="_blank"
                      rel="noreferrer"
                      onClick={(event) => {
                        event.preventDefault();
                        window.open(
                          createAvailabilityWhatsAppUrl({
                            productName: title,
                            productUrl: `${window.location.origin}/menu/${id}`,
                            size: selectedSize || undefined,
                            color: selectedColor || undefined,
                          }),
                          "_blank",
                          "noopener,noreferrer",
                        );
                      }}
                    >
                      <MessageCircle className="h-5 w-5" />
                      Contactar para confirmar disponibilidad
                    </a>
                  </Button>
                </div>
              ) : (
                <>
                  <Button
                    size="lg"
                    variant="outline"
                    className="border-primary text-primary hover:bg-secondary h-12 rounded-full"
                    onClick={() => handleAdd()}
                    disabled={!inStock}
                  >
                    Añadir a la bolsa
                  </Button>
                  <Button
                    size="lg"
                    className="bg-primary text-primary-foreground hover:bg-primary/90 h-12 rounded-full"
                    onClick={() => handleAdd(true)}
                    disabled={!inStock}
                  >
                    Comprar ahora <ArrowRight className="h-4 w-4" />
                  </Button>
                </>
              )}
            </div>
            {hasPrice && !requiresAvailabilityConfirmation && (
              <Button
                asChild
                size="lg"
                variant="outline"
                className="mt-3 h-12 w-full rounded-full border-[#128c7e] text-[#075e54] hover:bg-[#e8f7f4]"
              >
                <a
                  href={WHATSAPP_CHAT_URL}
                  target="_blank"
                  rel="noreferrer"
                  onClick={(event) => {
                    event.preventDefault();
                    window.open(
                      createAvailabilityWhatsAppUrl({
                        productName: title,
                        productUrl: `${window.location.origin}/menu/${id}`,
                      }),
                      "_blank",
                      "noopener,noreferrer",
                    );
                  }}
                >
                  <MessageCircle className="h-4 w-4" />
                  Consultar por WhatsApp
                </a>
              </Button>
            )}
            <div className="border-border text-muted-foreground mt-7 grid gap-3 border-t pt-6 text-sm sm:grid-cols-2">
              <p className="flex items-center gap-2">
                <Truck className="text-primary h-4 w-4" /> Envíos a todo el país
              </p>
              <p className="flex items-center gap-2">
                <Check className="text-primary h-4 w-4" /> Compra segura
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}

export { MenuItemDetails };
export type { MenuItemDetailsProps };
