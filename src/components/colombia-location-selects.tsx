"use client";

import type { ComponentProps } from "react";
import {
  COLOMBIA_DEPARTMENTS,
  getMunicipalitiesForDepartment,
} from "@/lib/colombia-locations";

const selectClassName =
  "border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-11 w-full rounded-md border px-3 text-sm outline-none focus-visible:ring-[3px] disabled:cursor-not-allowed disabled:opacity-50";

type LocationSelectProps = Omit<
  ComponentProps<"select">,
  "value" | "onChange"
> & {
  value: string;
  onChange: (value: string) => void;
};

export function ColombiaDepartmentSelect({
  value,
  onChange,
  ...props
}: LocationSelectProps) {
  const isKnownDepartment = COLOMBIA_DEPARTMENTS.some(
    (department) => department.name === value,
  );

  return (
    <select
      autoComplete="address-level1"
      className={selectClassName}
      value={value}
      {...props}
      onChange={(event) => onChange(event.target.value)}
    >
      <option value="">Selecciona un departamento</option>
      {value && !isKnownDepartment && <option value={value}>{value}</option>}
      {COLOMBIA_DEPARTMENTS.map((department) => (
        <option key={department.id} value={department.name}>
          {department.name}
        </option>
      ))}
    </select>
  );
}

export function ColombiaMunicipalitySelect({
  department,
  value,
  onChange,
  ...props
}: LocationSelectProps & {
  department: string;
}) {
  const municipalities = getMunicipalitiesForDepartment(department);
  const hasExactValue = municipalities.some(
    (municipality) => municipality.name === value,
  );

  return (
    <select
      autoComplete="address-level2"
      className={selectClassName}
      value={value}
      {...props}
      disabled={props.disabled === true || !department}
      onChange={(event) => onChange(event.target.value)}
    >
      <option value="">
        {department
          ? "Selecciona un municipio"
          : "Selecciona primero un departamento"}
      </option>
      {value && !hasExactValue && <option value={value}>{value}</option>}
      {municipalities.map((municipality) => (
        <option key={municipality.id} value={municipality.name}>
          {municipality.name}
        </option>
      ))}
    </select>
  );
}
