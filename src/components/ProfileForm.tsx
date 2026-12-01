"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/trpc/react";
import {
  ColombiaDepartmentSelect,
  ColombiaMunicipalitySelect,
} from "@/components/colombia-location-selects";

type ProfileFields = {
  name: string;
  phone: string;
  address: string;
  municipality: string;
  department: string;
};

const emptyFields: ProfileFields = {
  name: "",
  phone: "",
  address: "",
  municipality: "",
  department: "",
};

export function ProfileForm() {
  const utils = api.useUtils();
  const { data: profile, isLoading, error } = api.user.getProfile.useQuery();
  const [fields, setFields] = useState(emptyFields);
  const updateProfile = api.user.updateProfile.useMutation({
    onSuccess: async (updatedProfile) => {
      utils.user.getProfile.setData(undefined, updatedProfile);
      await utils.user.getProfile.invalidate();
    },
  });

  useEffect(() => {
    if (profile) {
      setFields({
        name: profile.name ?? "",
        phone: profile.phone ?? "",
        address: profile.address ?? "",
        municipality: profile.municipality ?? "",
        department: profile.department ?? "",
      });
    }
  }, [profile]);

  const updateField = (field: keyof ProfileFields, value: string) => {
    setFields((current) => ({ ...current, [field]: value }));
  };

  if (isLoading) {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-busy="true"
        className="space-y-4"
      >
        <p className="text-muted-foreground">Cargando tus datos...</p>
        <Skeleton className="h-11 w-full" aria-hidden="true" />
        <Skeleton className="h-11 w-full" aria-hidden="true" />
        <Skeleton className="h-11 w-2/3" aria-hidden="true" />
      </div>
    );
  }

  if (error || !profile) {
    return (
      <p role="alert" className="text-sm text-red-800">
        No fue posible cargar tus datos de perfil. Inténtalo de nuevo más tarde.
      </p>
    );
  }

  return (
    <form
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        updateProfile.mutate({
          name: fields.name,
          phone: fields.phone,
          address: fields.address,
          municipality: fields.municipality,
          department: fields.department,
        });
      }}
    >
      {profile.addressFieldsAvailable === false && (
        <p
          role="status"
          aria-live="polite"
          className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950"
        >
          La base de datos necesita una actualización para guardar el municipio
          y el departamento. Por ahora puedes consultar y actualizar los demás
          datos de tu perfil.
        </p>
      )}
      <div>
        <label
          htmlFor="profile-email"
          className="mb-2 block text-sm font-medium"
        >
          Correo electrónico
        </label>
        <Input id="profile-email" value={profile.email} disabled />
        <p className="text-muted-foreground mt-1 text-sm leading-6">
          Confirmamos el correo al crear la cuenta o al acceder con Google. No
          puedes cambiarlo aquí.
        </p>
      </div>
      <div>
        <label
          htmlFor="profile-name"
          className="mb-2 block text-sm font-medium"
        >
          Nombre (opcional)
        </label>
        <Input
          id="profile-name"
          autoComplete="name"
          maxLength={100}
          value={fields.name}
          onChange={(event) => updateField("name", event.target.value)}
        />
      </div>
      <div>
        <label
          htmlFor="profile-phone"
          className="mb-2 block text-sm font-medium"
        >
          Teléfono (opcional)
        </label>
        <Input
          id="profile-phone"
          type="tel"
          autoComplete="tel"
          maxLength={30}
          value={fields.phone}
          onChange={(event) => updateField("phone", event.target.value)}
        />
      </div>
      <div className="border-t border-stone-200 pt-5">
        <h2 className="font-medium">Dirección de entrega</h2>
        <p className="text-muted-foreground mt-1 text-sm">
          Si la guardas aquí, podrás seleccionarla al finalizar una compra.
        </p>
      </div>
      <div>
        <label
          htmlFor="profile-address"
          className="mb-2 block text-sm font-medium"
        >
          Dirección
        </label>
        <Input
          id="profile-address"
          autoComplete="street-address"
          maxLength={250}
          value={fields.address}
          onChange={(event) => updateField("address", event.target.value)}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="profile-department"
            className="mb-2 block text-sm font-medium"
          >
            Departamento
          </label>
          <ColombiaDepartmentSelect
            id="profile-department"
            value={fields.department}
            onChange={(value) => {
              setFields((current) => ({
                ...current,
                department: value,
                municipality: "",
              }));
            }}
          />
        </div>
        <div>
          <label
            htmlFor="profile-municipality"
            className="mb-2 block text-sm font-medium"
          >
            Municipio
          </label>
          <ColombiaMunicipalitySelect
            id="profile-municipality"
            department={fields.department}
            value={fields.municipality}
            onChange={(value) => updateField("municipality", value)}
          />
        </div>
      </div>
      {updateProfile.error && (
        <p role="alert" className="text-sm text-red-800">
          {updateProfile.error.message}
        </p>
      )}
      {updateProfile.data && (
        <p role="status" aria-live="polite" className="text-primary text-sm">
          {updateProfile.data.addressFieldsAvailable === false
            ? "Guardamos tus datos básicos. El municipio y el departamento requieren una actualización de la base de datos."
            : "Perfil actualizado."}
        </p>
      )}
      <Button
        type="submit"
        size="lg"
        className="min-h-11"
        disabled={updateProfile.isPending}
        aria-busy={updateProfile.isPending}
      >
        {updateProfile.isPending ? "Guardando..." : "Guardar cambios"}
      </Button>
    </form>
  );
}
