import ButtonLink from "@/components/main/buttonLink";
import {
  Archive,
  Fingerprint,
  TableProperties,
  Truck,
  UserRoundCog,
} from "lucide-react";
import { auth } from "@/server/auth";

const AdminLinks = [
  { text: "Pedidos", link: "/orders/", icon: TableProperties },
  { text: "Usuarios", link: "/users/", icon: UserRoundCog },
  { text: "Inventario", link: "/menu/inventory/", icon: Archive },
  { text: "Envíos", link: "/admin/shipping/", icon: Truck },
  {
    text: "Marca invisible",
    link: "/admin/watermark/",
    icon: Fingerprint,
  },
];

// Componente para mostrar los enlaces de navegación en la barra lateral según el rol del usuario
export default async function SidebarLinks() {
  const session = await auth();

  return (
    <div className="flex w-full flex-col gap-y-2">
      {session?.user.role === "ADMIN" &&
        AdminLinks.map((item) => (
          <ButtonLink key={item.link} href={item.link}>
            <item.icon />
            {item.text}
          </ButtonLink>
        ))}
    </div>
  );
}
