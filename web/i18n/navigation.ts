import { createNavigation } from "next-intl/navigation";
import { routing } from "./routing";

// Não usar Link/useRouter daqui para ir a /provar e /verificar (seção 5.2).
export const { Link, redirect, usePathname, useRouter, getPathname } = createNavigation(routing);
