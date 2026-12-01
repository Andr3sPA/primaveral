"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, LockKeyhole, Minus, Plus } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { api } from "@/trpc/react";
import { useCart } from "@/contexts/CartContext";
import { formatCOP } from "@/lib/format-currency";
import {
  ColombiaDepartmentSelect,
  ColombiaMunicipalitySelect,
} from "@/components/colombia-location-selects";
import { Button } from "./ui/button";
import { Card, CardContent } from "./ui/card";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "./ui/form";
import { Input } from "./ui/input";
import { RadioGroup, RadioGroupItem } from "./ui/radio-group";
import { Textarea } from "./ui/textarea";

const schema = z.object({
  name: z.string().max(100).optional(),
  email: z
    .string()
    .email("Indica un correo válido")
    .or(z.literal(""))
    .optional(),
  address: z.string().trim().min(8, "Indica una dirección completa").max(250),
  postalCode: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Indica un código postal colombiano de 6 dígitos")
    .or(z.literal(""))
    .optional(),
  municipality: z.string().trim().min(2, "Indica el municipio").max(100),
  department: z.string().trim().min(2, "Indica el departamento").max(100),
  phone: z.string().trim().max(30).optional(),
  confirmLivePayment: z.boolean(),
});

type CheckoutValues = z.infer<typeof schema>;
type AddressMode = "saved" | "new";

export function Checkout() {
  const router = useRouter();
  const { status: sessionStatus } = useSession();
  const isAuthenticated = sessionStatus === "authenticated";
  const {
    items,
    isHydrated,
    getTotalPrice,
    clearCart,
    updateQuantity,
    removeItem,
  } = useCart();
  const form = useForm<CheckoutValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: "",
      email: "",
      address: "",
      postalCode: "",
      municipality: "",
      department: "",
      phone: "",
      confirmLivePayment: false,
    },
  });
  const profileQuery = api.user.getProfile.useQuery(undefined, {
    enabled: isAuthenticated,
  });
  const wompiAvailability = api.order.getWompiAvailability.useQuery();
  const municipality = form.watch("municipality");
  const department = form.watch("department");
  const address = form.watch("address");
  const postalCode = form.watch("postalCode");
  const [quotedAddress, setQuotedAddress] = useState("");
  const [quotedPostalCode, setQuotedPostalCode] = useState("");
  useEffect(() => {
    const timeout = setTimeout(() => {
      setQuotedAddress(address);
      setQuotedPostalCode(postalCode?.trim() ?? "");
    }, 500);
    return () => clearTimeout(timeout);
  }, [address, postalCode]);
  const quoteIsDebouncing =
    address !== quotedAddress ||
    (postalCode?.trim() ?? "") !== quotedPostalCode;
  const shippingQuote = api.shipping.quote.useQuery(
    {
      items: items.map((item) => ({
        productId: item.id,
        quantity: item.quantity,
      })),
      municipality,
      department,
      address: quotedAddress,
      postalCode: /^\d{6}$/.test(quotedPostalCode) ? quotedPostalCode : "",
    },
    {
      enabled:
        items.length > 0 &&
        municipality.trim().length >= 2 &&
        department.trim().length >= 2,
      staleTime: 30_000,
    },
  );
  const [selectedShippingRateId, setSelectedShippingRateId] = useState("");
  const [addressMode, setAddressMode] = useState<AddressMode>("new");
  const [saveNewAddress, setSaveNewAddress] = useState(false);
  const createOrder = api.order.createNew.useMutation({
    onSuccess: () => clearCart(),
  });
  const subtotal = getTotalPrice();
  const selectedShippingOption = shippingQuote.data?.available
    ? shippingQuote.data.options.find(
        (option) => option.id === selectedShippingRateId,
      )
    : undefined;
  const profile = profileQuery.data;
  const hasSavedAddress = Boolean(
    profile?.address && profile.municipality && profile.department,
  );
  const { reset, setValue, setError, handleSubmit } = form;

  useEffect(() => {
    if (!shippingQuote.data?.available) {
      setSelectedShippingRateId("");
      return;
    }
    if (
      !shippingQuote.data.options.some(
        (option) => option.id === selectedShippingRateId,
      )
    ) {
      setSelectedShippingRateId(shippingQuote.data.options[0]?.id ?? "");
    }
  }, [selectedShippingRateId, shippingQuote.data]);

  useEffect(() => {
    if (!profile) return;

    reset({
      name: profile.name ?? "",
      email: profile.email,
      address: profile.address ?? "",
      municipality: profile.municipality ?? "",
      department: profile.department ?? "",
      phone: profile.phone ?? "",
      confirmLivePayment: false,
    });
    setAddressMode(hasSavedAddress ? "saved" : "new");
    setSaveNewAddress(false);
  }, [hasSavedAddress, profile, reset]);

  useEffect(() => {
    if (isHydrated && !items.length && !createOrder.isSuccess) {
      router.replace("/");
    }
  }, [isHydrated, items.length, createOrder.isSuccess, router]);

  const selectAddressMode = (mode: AddressMode) => {
    setAddressMode(mode);
    if (mode === "saved" && profile) {
      setValue("address", profile.address ?? "");
      setValue("municipality", profile.municipality ?? "");
      setValue("department", profile.department ?? "");
      setValue("phone", profile.phone ?? "");
    }
  };

  const onSubmit = (values: CheckoutValues) => {
    if (
      wompiAvailability.isLoading ||
      wompiAvailability.isError ||
      !wompiAvailability.data?.available ||
      quoteIsDebouncing ||
      shippingQuote.isFetching ||
      shippingQuote.isError ||
      !shippingQuote.data?.available ||
      !selectedShippingOption ||
      !shippingQuote.data.options.some(
        (option) => option.id === selectedShippingRateId,
      )
    ) {
      return;
    }
    if (
      wompiAvailability.data?.available &&
      wompiAvailability.data.mode === "production" &&
      !values.confirmLivePayment
    ) {
      form.setError("confirmLivePayment", {
        type: "required",
        message:
          "Confirma que autorizas un cobro real para pagar en Producción.",
      });
      return;
    }
    if (!isAuthenticated && !values.email) {
      setError("email", {
        type: "required",
        message: "El correo es obligatorio para comprar como invitado.",
      });
      return;
    }

    createOrder.mutate({
      items: items.map((item) => ({
        productId: item.id,
        quantity: item.quantity,
      })),
      address: values.address,
      postalCode: values.postalCode?.trim()
        ? values.postalCode.trim()
        : undefined,
      municipality: values.municipality,
      department: values.department,
      phone: values.phone?.trim() ? values.phone : undefined,
      email: isAuthenticated
        ? undefined
        : values.email?.trim()
          ? values.email
          : undefined,
      name: isAuthenticated
        ? undefined
        : values.name?.trim()
          ? values.name
          : undefined,
      saveAddress: isAuthenticated && addressMode === "new" && saveNewAddress,
      confirmLivePayment: values.confirmLivePayment,
      shippingRateId: selectedShippingRateId,
      quotedShippingCost: selectedShippingOption.shippingCost,
    });
  };

  if (!isHydrated || sessionStatus === "loading") {
    return (
      <main
        role="status"
        aria-busy="true"
        className="text-store-muted mx-auto max-w-6xl px-4 py-16 text-center text-base sm:px-6 sm:py-24"
      >
        Cargando tu carrito...
      </main>
    );
  }

  if (createOrder.isSuccess) {
    const checkout = createOrder.data.wompiCheckout;
    const confirmedOrder = createOrder.data;
    return (
      <main className="botanical-page mx-auto max-w-xl px-4 py-16 text-center sm:px-6 sm:py-24">
        <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-emerald-100 text-emerald-700">
          <LockKeyhole />
        </div>
        <h1 className="font-display mt-6 text-3xl font-semibold text-[#48235c]">
          {checkout ? "Pedido listo para pagar" : "¡Pedido recibido!"}
        </h1>
        <p className="text-store-muted mt-3 text-base leading-7">
          {checkout
            ? checkout.mode === "production"
              ? "El pedido quedará pendiente hasta la confirmación de Wompi. Al continuar se realizará un cobro real."
              : "El pedido quedará pendiente hasta que Wompi confirme el pago. Continúa al checkout seguro de Sandbox para probarlo."
            : "Te contactaremos para confirmar los detalles y el pago. Gracias por elegir piezas hechas con calma."}
        </p>
        <div className="mt-6 space-y-2 rounded-xl border border-[#d9c9df] bg-[#fbf6fa] p-4 text-left">
          <p className="flex justify-between gap-4 text-sm">
            <span>Productos</span>
            <span className="store-price">
              {formatCOP(confirmedOrder.subtotal)}
            </span>
          </p>
          <p className="flex justify-between gap-4 text-sm">
            <span>Envío</span>
            <span className="store-price">
              {formatCOP(confirmedOrder.shippingCost)}
            </span>
          </p>
          <p className="flex justify-between gap-4 border-t border-[#d9c9df] pt-2 font-semibold">
            <span>Total</span>
            <span className="store-price">
              {formatCOP(confirmedOrder.total)}
            </span>
          </p>
        </div>
        {checkout && (
          <form
            action={checkout.action}
            method="GET"
            className="mt-6 rounded-xl border border-[#d9c9df] bg-[#fbf6fa] p-4 text-left"
          >
            <input type="hidden" name="public-key" value={checkout.publicKey} />
            <input type="hidden" name="currency" value={checkout.currency} />
            <input
              type="hidden"
              name="amount-in-cents"
              value={checkout.amountInCents}
            />
            <input type="hidden" name="reference" value={checkout.reference} />
            <input
              type="hidden"
              name="signature:integrity"
              value={checkout.integritySignature}
            />
            <input
              type="hidden"
              name="redirect-url"
              value={checkout.redirectUrl}
            />
            <input
              type="hidden"
              name="customer-data:email"
              value={checkout.customerEmail}
            />
            <input
              type="hidden"
              name="customer-data:full-name"
              value={checkout.customerName}
            />
            <p className="text-sm leading-6 text-[#514060]">
              {checkout.mode === "production"
                ? "Se abrirá el checkout seguro de Wompi Producción y se cobrará dinero real."
                : "Se abrirá el checkout hospedado de Wompi Sandbox. No ingreses datos de tarjetas reales."}
            </p>
            <Button type="submit" size="lg" className="mt-4 min-h-12 w-full">
              {checkout.mode === "production"
                ? "Ir al checkout de Wompi"
                : "Ir al checkout de Wompi Sandbox"}
            </Button>
          </form>
        )}
        {createOrder.data?.trackingUrl && (
          <div className="mt-6 space-y-3 rounded-xl border border-[#d9c9df] bg-[#fbf6fa] p-4 text-left">
            <p className="font-medium text-[#35203f]">
              Guarda este enlace para consultar el estado de tu pedido:
            </p>
            <Button asChild size="lg" className="min-h-12 w-full">
              <Link href={createOrder.data.trackingUrl}>Seguir mi pedido</Link>
            </Button>
            <p className="text-sm leading-6 text-[#514060]">
              También te enviamos el enlace por correo. No lo compartas: permite
              ver el estado y los productos de tu compra.
            </p>
          </div>
        )}
        <Button
          size="lg"
          className="mt-8 min-h-12"
          onClick={() => router.push("/")}
        >
          Volver a la tienda
        </Button>
      </main>
    );
  }

  return (
    <main className="botanical-page mx-auto grid w-full max-w-6xl grid-cols-1 gap-8 px-4 py-8 sm:px-6 sm:py-12 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-10">
      <section>
        <button
          type="button"
          onClick={() => router.back()}
          className="mb-6 inline-flex min-h-11 items-center text-base font-medium text-[#48235c] underline-offset-4 hover:underline sm:mb-8"
        >
          ← Volver a la colección
        </button>
        <h1 className="font-display text-3xl font-semibold text-[#48235c] sm:text-4xl">
          Finalizar pedido
        </h1>
        <p className="mt-2 text-base leading-7 text-[#514060]">
          {isAuthenticated
            ? "Elige una dirección guardada o indica una nueva."
            : "Puedes completar tu compra sin crear una cuenta."}
        </p>
        <Card className="mt-8 rounded-2xl border-[#e7dbea] bg-white shadow-sm">
          <CardContent className="p-4 sm:p-8">
            <Form {...form}>
              <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
                {!isAuthenticated && (
                  <>
                    <FormField
                      control={form.control}
                      name="email"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Correo electrónico</FormLabel>
                          <FormControl>
                            <Input
                              {...field}
                              type="email"
                              autoComplete="email"
                              placeholder="tu@correo.com"
                              required
                              maxLength={254}
                              className="min-h-11"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="name"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Nombre (opcional)</FormLabel>
                          <FormControl>
                            <Input
                              {...field}
                              autoComplete="name"
                              maxLength={100}
                              className="min-h-11"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </>
                )}
                {isAuthenticated && hasSavedAddress && (
                  <div className="space-y-3">
                    <p className="text-base font-semibold text-[#35203f]">
                      Dirección de entrega
                    </p>
                    <RadioGroup
                      value={addressMode}
                      onValueChange={(value) => {
                        if (value === "saved" || value === "new") {
                          selectAddressMode(value);
                        }
                      }}
                      className="grid gap-3"
                    >
                      <label className="flex min-h-12 cursor-pointer items-start gap-3 rounded-xl border border-[#d9c9df] p-4">
                        <RadioGroupItem value="saved" className="mt-1" />
                        <span className="text-sm">
                          <span className="block font-medium">
                            Usar mi dirección guardada
                          </span>
                          <span className="text-[#514060]">
                            {profile?.address}, {profile?.municipality},{" "}
                            {profile?.department}
                          </span>
                        </span>
                      </label>
                      <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-[#d9c9df] p-4">
                        <RadioGroupItem value="new" />
                        <span className="text-sm font-medium">
                          Usar otra dirección
                        </span>
                      </label>
                    </RadioGroup>
                  </div>
                )}
                <FormField
                  control={form.control}
                  name="address"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Dirección</FormLabel>
                      <FormControl>
                        <Textarea
                          {...field}
                          placeholder="Calle, carrera, número, barrio"
                          readOnly={isAuthenticated && addressMode === "saved"}
                          maxLength={250}
                          className="min-h-24"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="postalCode"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Código postal (opcional)</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          inputMode="numeric"
                          autoComplete="postal-code"
                          placeholder="050001"
                          maxLength={6}
                          className="min-h-11"
                        />
                      </FormControl>
                      <p className="text-sm leading-6 text-[#514060]">
                        Se necesita para cotizar en tiempo real con Inter
                        Rapidísimo. Si lo omites, usaremos la estimación
                        configurada.
                      </p>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField
                    control={form.control}
                    name="department"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Departamento</FormLabel>
                        <FormControl>
                          <ColombiaDepartmentSelect
                            id={field.name}
                            value={field.value}
                            required
                            disabled={
                              isAuthenticated && addressMode === "saved"
                            }
                            onChange={(value) => {
                              field.onChange(value);
                              setValue("municipality", "");
                            }}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="municipality"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Municipio</FormLabel>
                        <FormControl>
                          <ColombiaMunicipalitySelect
                            id={field.name}
                            department={department}
                            value={field.value}
                            required
                            disabled={
                              isAuthenticated && addressMode === "saved"
                            }
                            onChange={field.onChange}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
                <FormField
                  control={form.control}
                  name="phone"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Teléfono (opcional)</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          type="tel"
                          autoComplete="tel"
                          placeholder="+57 300 000 0000"
                          readOnly={isAuthenticated && addressMode === "saved"}
                          maxLength={30}
                          className="min-h-11"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                {isAuthenticated && addressMode === "new" && (
                  <label className="flex items-center gap-3 text-sm">
                    <input
                      type="checkbox"
                      checked={saveNewAddress}
                      onChange={(event) =>
                        setSaveNewAddress(event.target.checked)
                      }
                      className="h-4 w-4 rounded border-stone-300"
                    />
                    Guardar esta dirección en mi perfil
                  </label>
                )}
                <section className="space-y-3 rounded-xl border border-[#d9c9df] bg-[#fbf6fa] p-4">
                  <h2 className="text-base font-semibold text-[#35203f]">
                    Pago en línea
                  </h2>
                  {wompiAvailability.data?.available ? (
                    <p className="text-base leading-6 text-[#514060]">
                      {wompiAvailability.data.mode === "production"
                        ? "Tarjeta o PSE con Wompi. El pago se realizará con dinero real."
                        : "Tarjeta o PSE con Wompi Sandbox (pruebas)."}
                    </p>
                  ) : (
                    <p className="text-base leading-6 text-[#514060]">
                      El pago en línea no está disponible temporalmente. No es
                      posible confirmar el pedido hasta restablecerlo.
                    </p>
                  )}
                  {wompiAvailability.data?.available &&
                    wompiAvailability.data.mode === "production" && (
                      <label className="flex items-start gap-3 text-base leading-6 text-[#35203f]">
                        <input
                          type="checkbox"
                          {...form.register("confirmLivePayment")}
                          className="mt-1 h-4 w-4 shrink-0 rounded border-stone-300"
                        />
                        Confirmo que este pago es real y autorizo el cobro del
                        monto mostrado.
                      </label>
                    )}
                  {form.formState.errors.confirmLivePayment && (
                    <p role="alert" className="text-sm text-red-700">
                      {form.formState.errors.confirmLivePayment.message}
                    </p>
                  )}
                  {wompiAvailability.isLoading && (
                    <p role="status" className="text-store-muted text-base">
                      Consultando disponibilidad del pago en línea...
                    </p>
                  )}
                  {wompiAvailability.error && (
                    <div className="space-y-3">
                      <p role="alert" className="text-base text-red-700">
                        No pudimos comprobar el pago en línea. Inténtalo de
                        nuevo antes de confirmar.
                      </p>
                      <Button
                        type="button"
                        variant="outline"
                        className="min-h-11 text-base whitespace-normal"
                        disabled={wompiAvailability.isFetching}
                        onClick={() => void wompiAvailability.refetch()}
                      >
                        {wompiAvailability.isFetching
                          ? "Comprobando pago en línea..."
                          : "Volver a comprobar el pago en línea"}
                      </Button>
                    </div>
                  )}
                </section>
                {profileQuery.error && (
                  <p
                    role="alert"
                    className="rounded-lg bg-red-50 p-3 text-sm text-red-700"
                  >
                    No fue posible cargar tu perfil:{" "}
                    {profileQuery.error.message}
                  </p>
                )}
                <section
                  aria-labelledby="shipping-quote-heading"
                  aria-busy={shippingQuote.isFetching}
                  className="space-y-3 rounded-xl border border-[#d9c9df] bg-white p-4"
                >
                  <h2
                    id="shipping-quote-heading"
                    className="font-semibold text-[#35203f]"
                  >
                    Precio del envío
                  </h2>
                  {shippingQuote.isFetching && (
                    <p role="status" className="text-sm text-[#514060]">
                      Calculando opciones para la dirección...
                    </p>
                  )}
                  {quoteIsDebouncing && (
                    <p role="status" className="text-sm text-[#514060]">
                      Actualizando la dirección para cotizar...
                    </p>
                  )}
                  {shippingQuote.isError && (
                    <div className="space-y-2">
                      <p role="alert" className="text-sm text-red-700">
                        No fue posible cotizar el envío. Reintenta antes de
                        confirmar el pedido.
                      </p>
                      <Button
                        type="button"
                        variant="outline"
                        className="min-h-11"
                        disabled={shippingQuote.isFetching}
                        onClick={() => void shippingQuote.refetch()}
                      >
                        Volver a cotizar
                      </Button>
                    </div>
                  )}
                  {!municipality.trim() || !department.trim() ? (
                    <p className="text-sm leading-6 text-[#514060]">
                      Indica municipio y departamento para consultar las
                      opciones de envío en Colombia.
                    </p>
                  ) : shippingQuote.data && !shippingQuote.data.available ? (
                    <p
                      role="status"
                      className="text-sm leading-6 text-[#514060]"
                    >
                      {shippingQuote.data.reason === "weight_not_configured"
                        ? "No pudimos calcular el peso de las prendas del pedido."
                        : "No fue posible calcular el envío para esta dirección. Revisa el municipio y el departamento."}
                    </p>
                  ) : shippingQuote.data?.available ? (
                    <fieldset className="space-y-2">
                      <legend className="text-sm text-[#514060]">
                        Selecciona la opción de envío
                      </legend>
                      {shippingQuote.data.options.map((option) => (
                        <label
                          key={option.id}
                          className="flex min-h-12 cursor-pointer items-start gap-3 rounded-lg border border-[#d9c9df] p-3"
                        >
                          <input
                            type="radio"
                            name="shippingRate"
                            value={option.id}
                            checked={selectedShippingRateId === option.id}
                            onChange={() =>
                              setSelectedShippingRateId(option.id)
                            }
                            className="mt-1 size-4"
                          />
                          <span className="flex min-w-0 flex-1 flex-wrap justify-between gap-x-3 gap-y-1 text-sm">
                            <span className="font-medium">
                              {option.provider === "envia"
                                ? `Inter Rapidísimo · ${option.service?.replace(/[_-]+/g, " ") ?? "cotización"}`
                                : option.provisional
                                  ? "Tarifa de respaldo"
                                  : "Tarifa configurada"}
                            </span>
                            <span className="store-price">
                              {formatCOP(option.shippingCost)}
                              {option.provider === "envia"
                                ? " · precio confirmado"
                                : " · calculado"}
                            </span>
                          </span>
                        </label>
                      ))}
                      {shippingQuote.data.options.some(
                        (option) => option.provider === "envia",
                      ) && (
                        <p className="text-sm leading-6 text-[#514060]">
                          Este es el precio de envío confirmado para tu pedido:
                          cotización actual de Envia más un margen de seguridad
                          del{" "}
                          {
                            shippingQuote.data.options.find(
                              (option) => option.provider === "envia",
                            )?.shippingMarginPercent
                          }
                          %. Primaveral gestiona el despacho directamente con
                          Inter Rapidísimo, por lo que su cobro puede diferir de
                          la cotización de Envia.
                        </p>
                      )}
                      {selectedShippingOption &&
                        selectedShippingOption.provider !== "envia" && (
                          <p className="text-sm leading-6 text-[#514060]">
                            No hay una cotización de Envia en tiempo real para
                            esta solicitud. Se aplica una tarifa{" "}
                            {selectedShippingOption.provisional
                              ? "nacional de respaldo"
                              : "configurada por Primaveral"}
                            ; este es el importe que se suma al pedido, pero el
                            costo al despachar con Inter Rapidísimo puede
                            diferir.
                          </p>
                        )}
                    </fieldset>
                  ) : null}
                </section>
                {createOrder.error && (
                  <p
                    role="alert"
                    className="rounded-lg bg-red-50 p-3 text-sm text-red-700"
                  >
                    {createOrder.error.message}
                  </p>
                )}
                <div className="rounded-xl border border-[#d9c9df] bg-[#fbf6fa] p-4 text-base leading-6 text-[#35203f]">
                  <p className="flex flex-wrap items-baseline justify-between gap-x-3 font-semibold">
                    <span>Subtotal de productos</span>
                    <span className="store-price">{formatCOP(subtotal)}</span>
                  </p>
                  <p className="mt-2 flex justify-between gap-3 text-[#514060]">
                    <span>
                      {!selectedShippingOption
                        ? "Envío"
                        : selectedShippingOption.provider === "envia"
                          ? "Envío confirmado"
                          : selectedShippingOption.provisional
                            ? "Envío de respaldo"
                            : "Envío configurado"}
                    </span>
                    <span className="store-price">
                      {selectedShippingOption
                        ? formatCOP(selectedShippingOption.shippingCost)
                        : "No disponible"}
                    </span>
                  </p>
                  <p className="mt-2 flex justify-between gap-3 border-t border-[#d9c9df] pt-2 font-semibold">
                    <span>Total</span>
                    <span className="store-price">
                      {selectedShippingOption
                        ? formatCOP(
                            subtotal + selectedShippingOption.shippingCost,
                          )
                        : "No disponible"}
                    </span>
                  </p>
                </div>
                <Button
                  type="submit"
                  disabled={
                    createOrder.isPending ||
                    !items.length ||
                    (isAuthenticated && profileQuery.isLoading) ||
                    quoteIsDebouncing ||
                    shippingQuote.isFetching ||
                    shippingQuote.isError ||
                    !shippingQuote.data?.available ||
                    !selectedShippingRateId ||
                    wompiAvailability.isLoading ||
                    wompiAvailability.isError ||
                    !wompiAvailability.data?.available
                  }
                  className="min-h-12 w-full rounded-full bg-[#48235c] px-4 py-3 text-base font-semibold whitespace-normal text-white hover:bg-[#382047]"
                >
                  {createOrder.isPending ? (
                    <>
                      <Loader2
                        className="mr-2 animate-spin"
                        aria-hidden="true"
                      />
                      Guardando pedido...
                    </>
                  ) : (
                    "Preparar pedido y continuar al pago"
                  )}
                </Button>
              </form>
            </Form>
          </CardContent>
        </Card>
      </section>
      <aside>
        <Card className="rounded-2xl border-[#e7dbea] bg-white shadow-sm">
          <CardContent className="p-4 sm:p-6">
            <h2 className="font-display text-xl font-semibold text-[#48235c]">
              Resumen
            </h2>
            <div className="mt-5 space-y-4">
              {items.map((item) => (
                <div
                  key={`${item.id}-${item.size}-${item.color}`}
                  className="flex flex-col gap-3 border-b border-[#eee5f0] py-4 last:border-b-0 sm:flex-row sm:items-center"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-[#f2eaf5]">
                      {item.imageUrl && (
                        <Image
                          src={item.imageUrl}
                          alt=""
                          width={56}
                          height={56}
                          className="h-full w-full object-cover"
                        />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-base font-medium break-words text-[#35203f]">
                        {item.title}
                      </p>
                      <p className="store-price text-base text-[#514060]">
                        {formatCOP(item.price)}
                      </p>
                      {item.fulfillmentType === "SOURCED_TO_ORDER" && (
                        <p className="mt-1 text-sm text-[#514060]">
                          Entrega estimada:{" "}
                          {item.leadTimeDays && item.leadTimeDays > 0
                            ? `${item.leadTimeDays} ${item.leadTimeDays === 1 ? "día" : "días"}`
                            : "por confirmar"}
                        </p>
                      )}
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          aria-label={`Quitar una unidad de ${item.title}`}
                          onClick={() =>
                            updateQuantity(
                              item.id,
                              item.quantity - 1,
                              item.size,
                              item.color,
                            )
                          }
                          className="grid min-h-11 min-w-11 place-items-center rounded-full border border-[#bcaac5] text-[#48235c] hover:bg-[#f5eaf4]"
                        >
                          <Minus className="h-4 w-4" />
                        </button>
                        <span className="text-base">{item.quantity}</span>
                        <button
                          type="button"
                          aria-label={`Agregar una unidad de ${item.title}`}
                          onClick={() =>
                            updateQuantity(
                              item.id,
                              item.quantity + 1,
                              item.size,
                              item.color,
                            )
                          }
                          className="grid min-h-11 min-w-11 place-items-center rounded-full border border-[#bcaac5] text-[#48235c] hover:bg-[#f5eaf4]"
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            removeItem(item.id, item.size, item.color)
                          }
                          className="inline-flex min-h-11 items-center px-2 text-base text-[#48235c] underline-offset-4 hover:underline"
                        >
                          Quitar
                        </button>
                      </div>
                    </div>
                  </div>
                  <p className="store-price self-end text-base font-semibold text-[#35203f] sm:self-center">
                    {formatCOP(item.price * item.quantity)}
                  </p>
                </div>
              ))}
            </div>
            <div className="mt-6 space-y-2 border-t border-[#e7dbea] pt-5 text-base text-[#35203f]">
              <p className="flex justify-between gap-3">
                <span>Subtotal de productos</span>
                <span className="store-price">{formatCOP(subtotal)}</span>
              </p>
              <p className="flex justify-between gap-3">
                <span>
                  {!selectedShippingOption
                    ? "Envío"
                    : selectedShippingOption.provider === "envia"
                      ? "Envío confirmado"
                      : selectedShippingOption.provisional
                        ? "Envío de respaldo"
                        : "Envío configurado"}
                </span>
                <span className="store-price">
                  {shippingQuote.data?.available
                    ? formatCOP(
                        shippingQuote.data.options.find(
                          (option) => option.id === selectedShippingRateId,
                        )?.shippingCost ?? 0,
                      )
                    : "No disponible"}
                </span>
              </p>
              <p className="flex justify-between gap-3 border-t border-[#e7dbea] pt-2 text-lg font-semibold">
                <span>Total</span>
                <span className="store-price">
                  {shippingQuote.data?.available
                    ? formatCOP(
                        subtotal +
                          (shippingQuote.data.options.find(
                            (option) => option.id === selectedShippingRateId,
                          )?.shippingCost ?? 0),
                      )
                    : "No disponible"}
                </span>
              </p>
            </div>
            {!shippingQuote.data?.available && (
              <p className="text-store-muted mt-3 text-base leading-6">
                El pedido no se puede confirmar hasta que haya una tarifa real
                para el peso y destino indicados.
              </p>
            )}
          </CardContent>
        </Card>
      </aside>
    </main>
  );
}
