import divisions from "@/lib/data/colombia-divisions.json";

/*
 * Adapted from Colombia Administrative Divisions by Open Admin Data:
 * https://github.com/open-admin-data/colombia-administrative-divisions
 * Data is CC BY 4.0: https://creativecommons.org/licenses/by/4.0/
 * This copy keeps department/municipality names and IDs, correcting Quindío's
 * accent (updated 2026-09-08).
 */

const spanishNameOrder = new Intl.Collator("es-CO", { sensitivity: "base" });

export const COLOMBIA_DEPARTMENTS = [...divisions.departments].sort(
  (first, second) => spanishNameOrder.compare(first.name, second.name),
);
export const COLOMBIA_MUNICIPALITIES = [...divisions.municipalities].sort(
  (first, second) => spanishNameOrder.compare(first.name, second.name),
);

export function getMunicipalitiesForDepartment(departmentName: string) {
  const department = normalizeColombiaLocation(departmentName);
  return COLOMBIA_MUNICIPALITIES.filter(
    (municipality) =>
      normalizeColombiaLocation(municipality.departmentName) === department,
  );
}

export function isColombiaDestination(
  municipalityName: string,
  departmentName: string,
) {
  const destination = normalizeColombiaDestination(
    municipalityName,
    departmentName,
  );

  return COLOMBIA_MUNICIPALITIES.some((entry) => {
    const location = normalizeColombiaDestination(
      entry.name,
      entry.departmentName,
    );
    return (
      location.municipality === destination.municipality &&
      location.department === destination.department
    );
  });
}

export function normalizeColombiaDestination(
  municipalityName: string,
  departmentName: string,
) {
  const normalizedMunicipality = normalizeColombiaLocation(municipalityName);
  const municipality =
    normalizedMunicipality.replace(/[\s,.]/g, "") === "bogotadc"
      ? "bogota"
      : normalizedMunicipality;
  const department = normalizeColombiaLocation(departmentName);
  if (
    municipality === "bogota" &&
    (department === "cundinamarca" ||
      department.replace(/[\s,.]/g, "") === "bogotadc")
  ) {
    return { municipality, department: "bogota-dc" };
  }
  return { municipality, department };
}

export function normalizeColombiaLocation(value: string) {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .trim()
    .toLocaleLowerCase("es-CO");
}
