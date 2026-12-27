import { defineConfig } from "vite";

export default defineConfig({
  // "./" = hra funguje v jakékoli podsložce (na GitHub Pages bude /nikys-kitchen-hra/)
  base: "./",
  build: {
    // Herní engine Phaser má sám asi 1,5 MB (415 kB po zabalení) – víc se zmenšit nedá.
    // Limit je nastavený nad něj, aby varování upozornilo jen na skutečný nárůst.
    chunkSizeWarningLimit: 1700,
  },
  server: {
    port: 5173,
    // jen pro vývoj: automatické testy v Dockeru otevírají hru přes tuhle adresu
    allowedHosts: ["host.docker.internal"],
    // Docker na Windows nevidí změny souborů sám od sebe → kontrolujeme je pravidelně
    watch: { usePolling: true, interval: 300 },
  },
});
