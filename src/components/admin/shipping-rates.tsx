"use client";

import * as React from "react";
import { toast } from "sonner";
import type { RouterOutputs } from "@/trpc/react";
import { api } from "@/trpc/react";
import { formatCOP } from "@/lib/format-currency";
import {
  ColombiaDepartmentSelect,
  ColombiaMunicipalitySelect,
} from "@/components/colombia-location-selects";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type ShippingRate = RouterOutputs["shipping"]["getRates"][number];
type RateFields = Omit<
  ShippingRate,
  "id" | "createdAt" | "updatedAt" | "marginPercent"
>;

const emptyRate: RateFields = {
  destinationMunicipality: "",
  destinationDepartment: "",
  packageWeightGrams: 0,
  minWeightGrams: 1,
  maxWeightGrams: 1,
  cost: 0,
  active: true,
};

function toFields(rate: ShippingRate): RateFields {
  return {
    destinationMunicipality: rate.destinationMunicipality,
    destinationDepartment: rate.destinationDepartment,
    packageWeightGrams: rate.packageWeightGrams,
    minWeightGrams: rate.minWeightGrams,
    maxWeightGrams: rate.maxWeightGrams,
    cost: rate.cost,
    active: rate.active,
  };
}

function ShippingSettingsForm() {
  const utils = api.useUtils();
  const {
    data: settings,
    isLoading,
    error,
  } = api.shipping.getSettings.useQuery();
  const [defaultWeight, setDefaultWeight] = React.useState<string | null>(null);
  const [packageWeight, setPackageWeight] = React.useState<string | null>(null);
  const [fallbackCost, setFallbackCost] = React.useState<string | null>(null);
  const [margin, setMargin] = React.useState<string | null>(null);
  const updateSettings = api.shipping.updateSettings.useMutation({
    onSuccess: async () => {
      toast.success("Configuración general de envíos guardada.");
      setDefaultWeight(null);
      setPackageWeight(null);
      setFallbackCost(null);
      setMargin(null);
      await utils.shipping.getSettings.invalidate();
      await utils.shipping.quote.invalidate();
    },
    onError: (mutationError) => toast.error(mutationError.message),
  });

  if (isLoading) return <p role="status">Cargando configuración...</p>;
  if (error)
    return (
      <p role="alert" className="text-red-700">
        No fue posible cargar la configuración: {error.message}
      </p>
    );
  if (!settings) return null;

  return (
    <form
      className="grid gap-4 sm:grid-cols-2"
      onSubmit={(event) => {
        event.preventDefault();
        updateSettings.mutate({
          defaultGarmentWeightGrams: Number(
            defaultWeight ?? settings.defaultGarmentWeightGrams,
          ),
          defaultPackageWeightGrams: Number(
            packageWeight ?? settings.defaultPackageWeightGrams,
          ),
          fallbackBaseCost: Number(fallbackCost ?? settings.fallbackBaseCost),
          marginPercent: Number(margin ?? settings.marginPercent),
        });
      }}
    >
      <div className="space-y-1.5">
        <Label htmlFor="defaultGarmentWeightGrams">
          Peso predeterminado por prenda (gramos)
        </Label>
        <Input
          id="defaultGarmentWeightGrams"
          type="number"
          min={100}
          max={5000}
          step={50}
          value={defaultWeight ?? settings.defaultGarmentWeightGrams}
          onChange={(event) => setDefaultWeight(event.target.value)}
          required
          className="min-h-11"
        />
        <p className="text-muted-foreground text-xs">
          Se aplica solo a prendas sin peso individual y se multiplica por la
          cantidad.
        </p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="defaultPackageWeightGrams">
          Peso predeterminado del empaque (gramos)
        </Label>
        <Input
          id="defaultPackageWeightGrams"
          type="number"
          min={0}
          max={10000}
          step={50}
          value={packageWeight ?? settings.defaultPackageWeightGrams}
          onChange={(event) => setPackageWeight(event.target.value)}
          required
          className="min-h-11"
        />
        <p className="text-muted-foreground text-xs">
          Se suma al peso estimado de las prendas para cotizar.
        </p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="shippingFallbackBaseCost">
          Costo base estimado provisional (COP)
        </Label>
        <Input
          id="shippingFallbackBaseCost"
          type="number"
          min={1}
          max={100000000}
          step={1000}
          value={fallbackCost ?? settings.fallbackBaseCost}
          onChange={(event) => setFallbackCost(event.target.value)}
          required
          className="min-h-11"
        />
        <p className="text-muted-foreground text-xs">
          Respaldo nacional cuando no hay una tarifa específica configurada; no
          representa una tarifa oficial de la transportadora.
        </p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="shippingMarginPercent">Margen de seguridad (%)</Label>
        <Input
          id="shippingMarginPercent"
          type="number"
          min={1}
          max={100}
          step={1}
          value={margin ?? settings.marginPercent}
          onChange={(event) => setMargin(event.target.value)}
          required
          className="min-h-11"
        />
        <p className="text-muted-foreground text-xs">
          Se suma a la tarifa base para cubrir variaciones de peso y empaque.
        </p>
      </div>
      <Button
        type="submit"
        disabled={updateSettings.isPending}
        className="min-h-11 sm:col-span-2 sm:w-fit"
      >
        {updateSettings.isPending ? "Guardando..." : "Guardar configuración"}
      </Button>
    </form>
  );
}

function RateForm({
  initialValue,
  submitLabel,
  saving,
  onSubmit,
}: {
  initialValue: RateFields;
  submitLabel: string;
  saving: boolean;
  onSubmit: (value: RateFields) => void;
}) {
  const [fields, setFields] = React.useState(initialValue);
  const formId = React.useId();
  const updateNumber = (
    field: "packageWeightGrams" | "minWeightGrams" | "maxWeightGrams" | "cost",
    value: string,
  ) =>
    setFields((current) => ({
      ...current,
      [field]: value === "" ? 0 : Number(value),
    }));

  return (
    <form
      id={formId}
      className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(fields);
      }}
    >
      <div className="space-y-1.5">
        <Label htmlFor={`${formId}-destinationDepartment`}>
          Departamento de destino
        </Label>
        <ColombiaDepartmentSelect
          id={`${formId}-destinationDepartment`}
          value={fields.destinationDepartment}
          required
          onChange={(destinationDepartment) =>
            setFields((current) => ({
              ...current,
              destinationDepartment,
              destinationMunicipality: "",
            }))
          }
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`${formId}-destinationMunicipality`}>
          Municipio de destino
        </Label>
        <ColombiaMunicipalitySelect
          id={`${formId}-destinationMunicipality`}
          department={fields.destinationDepartment}
          value={fields.destinationMunicipality}
          required
          onChange={(destinationMunicipality) =>
            setFields((current) => ({ ...current, destinationMunicipality }))
          }
        />
      </div>
      {(
        [
          ["packageWeightGrams", "Peso estimado del empaque (g)", 0, 10000],
          ["minWeightGrams", "Peso mínimo (gramos)", 1, 100000],
          ["maxWeightGrams", "Peso máximo (gramos)", 1, 100000],
          ["cost", "Tarifa base consultada (COP)", 1, 100000000],
        ] as const
      ).map(([field, label, min, max]) => (
        <div key={field} className="space-y-1.5">
          <Label htmlFor={`${formId}-${field}`}>{label}</Label>
          <Input
            id={`${formId}-${field}`}
            type="number"
            min={min}
            max={max}
            step={1}
            value={fields[field]}
            onChange={(event) => updateNumber(field, event.target.value)}
            required
            className="min-h-11"
          />
        </div>
      ))}
      <label className="flex min-h-11 items-center gap-3 text-sm sm:col-span-2 lg:col-span-3">
        <input
          type="checkbox"
          checked={fields.active}
          onChange={(event) =>
            setFields((current) => ({
              ...current,
              active: event.target.checked,
            }))
          }
          className="size-4"
        />
        Tarifa activa para cotizar
      </label>
      <Button
        type="submit"
        disabled={saving}
        className="min-h-11 sm:col-span-2 lg:col-span-3 lg:w-fit"
      >
        {saving ? "Guardando..." : submitLabel}
      </Button>
    </form>
  );
}

export function ShippingRates() {
  const utils = api.useUtils();
  const { data: rates, isLoading, error } = api.shipping.getRates.useQuery();
  const createRate = api.shipping.createRate.useMutation({
    onSuccess: async () => {
      toast.success("Tarifa de envío creada.");
      await utils.shipping.getRates.invalidate();
    },
    onError: (mutationError) => toast.error(mutationError.message),
  });
  const updateRate = api.shipping.updateRate.useMutation({
    onSuccess: async () => {
      toast.success("Tarifa de envío actualizada.");
      await utils.shipping.getRates.invalidate();
    },
    onError: (mutationError) => toast.error(mutationError.message),
  });
  const deleteRate = api.shipping.deleteRate.useMutation({
    onSuccess: async () => {
      toast.success("Tarifa eliminada.");
      await utils.shipping.getRates.invalidate();
    },
    onError: (mutationError) => toast.error(mutationError.message),
  });

  return (
    <div className="space-y-8">
      <section className="space-y-4 rounded-xl border p-4 sm:p-6">
        <div>
          <h2 className="text-xl font-semibold">Configuración general</h2>
          <p className="text-muted-foreground mt-1 text-sm leading-6">
            Define el peso de las prendas y del empaque, el costo provisional
            nacional y el margen aplicado a las cotizaciones.
          </p>
        </div>
        <ShippingSettingsForm />
      </section>
      <section className="space-y-4 rounded-xl border p-4 sm:p-6">
        <div>
          <h2 className="text-xl font-semibold">Añadir tarifa</h2>
          <p className="text-muted-foreground mt-1 text-sm leading-6">
            Configura tarifas consultadas con la transportadora desde Medellín.
            Si no hay una tarifa para el destino o el rango de peso, se usará el
            costo provisional nacional definido arriba más el margen.
          </p>
        </div>
        <p className="bg-muted rounded-lg p-3 text-sm leading-6">
          Origen fijo: Medellín, Antioquia · Transportadora: Inter Rapidísimo.
          El catálogo cubre los 33 departamentos y 1.122 municipios de Colombia.
          El peso calculado suma prendas y empaque; no se muestra al comprador.
        </p>
        <RateForm
          initialValue={emptyRate}
          submitLabel="Crear tarifa"
          saving={createRate.isPending}
          onSubmit={(value) => createRate.mutate(value)}
        />
      </section>

      <section className="space-y-4">
        <h2 className="text-xl font-semibold">Rangos por destino y peso</h2>
        {isLoading && <p role="status">Cargando tarifas...</p>}
        {error && (
          <p role="alert" className="text-red-700">
            No fue posible cargar las tarifas: {error.message}
          </p>
        )}
        {rates?.length === 0 && (
          <p className="rounded-xl border border-dashed p-6 text-sm leading-6">
            Aún no hay tarifas específicas. El checkout usará el costo
            provisional nacional hasta que configures tarifas consultadas.
          </p>
        )}
        {rates?.map((rate) => (
          <article
            key={rate.id}
            className="space-y-4 rounded-xl border p-4 sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-semibold">
                  Inter Rapidísimo · Medellín → {rate.destinationMunicipality},{" "}
                  {rate.destinationDepartment}
                </h3>
                <p className="text-muted-foreground text-sm">
                  {rate.active ? "Activa" : "Inactiva"} · Base{" "}
                  {formatCOP(rate.cost)} de base · Empaque{" "}
                  {rate.packageWeightGrams} g
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                disabled={deleteRate.isPending}
                onClick={() => {
                  if (
                    window.confirm(
                      `¿Eliminar la tarifa para ${rate.destinationMunicipality}?`,
                    )
                  ) {
                    deleteRate.mutate(rate.id);
                  }
                }}
              >
                Eliminar
              </Button>
            </div>
            <RateForm
              initialValue={toFields(rate)}
              submitLabel="Guardar cambios"
              saving={updateRate.isPending}
              onSubmit={(value) => updateRate.mutate({ id: rate.id, ...value })}
            />
          </article>
        ))}
      </section>
    </div>
  );
}
