// Testes do site. O tsconfig deixa o JSX para o Next ("preserve"); nos testes, o próprio Vite
// transforma o JSX, para os testes que desenham um componente com react-dom/server. O "@/"
// é o mesmo do tsconfig (a pasta web/).
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  oxc: { jsx: { runtime: "automatic" } },
  resolve: { alias: { "@/": fileURLToPath(new URL("./", import.meta.url)) } },
});
