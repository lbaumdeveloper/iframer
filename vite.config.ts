import { defineConfig } from "vite";
import { resolve } from "path";
import dts from "vite-plugin-dts";

export default defineConfig({
  build: {
    lib: {
      entry: resolve(__dirname, "iframer.ts"),
      name: "Iframer",
      fileName: "iframer",
    },
  },
  plugins: [dts()],
});
