const ENTRY_POINTS = "^src/(app|pages|actions)/|^src/(middleware|worker)\\.ts$";
const DOMAIN_FILES = "^src/[^/]+/(types|rules)(\\.ts$|/)";
const SERVER_ONLY = "^src/[^/]+/(store|flows|tables|actions)(\\.ts$|/)|^src/organizze/";
const CLIENT_CODE = "\\.tsx$|^src/[^/]+/(ui|queries)\\.ts$|^src/charts/";
const FRAMEWORK_PACKAGES = "node_modules/(astro|@astrojs|react|react-dom|drizzle-orm|pg)/";

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: "no-circular",
      severity: "error",
      comment:
        "No cycles between modules. If two buckets need each other, the shared part is its own bucket.",
      from: {},
      to: { circular: true },
    },
    {
      name: "import-buckets-through-index",
      severity: "error",
      comment:
        "Buckets import each other only through index.ts. shared/ is a set of standalone modules, imported directly.",
      from: { path: "^src/([^/]+)/" },
      to: {
        path: "^src/[^/]+/",
        pathNot: [
          "^src/$1/",
          "^src/[^/]+/index\\.ts$",
          "^src/[^/]+/actions\\.ts$",
          "^src/[^/]+/(ui|queries)\\.ts$",
          "^src/app/",
          "^src/shared/",
        ],
      },
    },
    {
      name: "only-the-actions-entry-imports-bucket-actions",
      severity: "error",
      comment:
        "Bucket actions.ts files import astro:actions, which only Astro can resolve, so src/actions/index.ts is their only importer. Bucket indexes leave them out because drizzle-kit and Vitest load the indexes.",
      from: { pathNot: "^src/actions/index\\.ts$" },
      to: { path: "^src/[^/]+/actions\\.ts$" },
    },
    {
      name: "only-entry-points-import-app",
      severity: "error",
      comment: "app/ knows every bucket, so only Astro entry points may import it.",
      from: { path: "^src/", pathNot: ENTRY_POINTS },
      to: { path: "^src/app/" },
    },
    {
      name: "shared-has-no-domain-knowledge",
      severity: "error",
      comment: "shared/ never imports a domain bucket.",
      from: { path: "^src/shared/" },
      to: { path: "^src/", pathNot: "^src/shared/" },
    },
    {
      name: "domain-is-pure",
      severity: "error",
      comment: "types and rules never import Astro, React, Drizzle, pg or server-only code.",
      from: { path: DOMAIN_FILES, pathNot: "\\.test\\.ts$" },
      to: { path: [FRAMEWORK_PACKAGES, SERVER_ONLY] },
    },
    {
      name: "client-code-never-reaches-server-code",
      severity: "ignore",
      comment:
        "React components, and the ui.ts and queries.ts surfaces they import, end up in the browser bundle. Nothing they import, directly or through other modules, may be server code. That is why components import other buckets through ui.ts, never index.ts, which re-exports stores and flows.",
      from: { path: CLIENT_CODE, pathNot: "\\.test\\.tsx?$" },
      to: { path: [SERVER_ONLY, "node_modules/(pg|drizzle-orm)/"], reachable: true },
    },
    {
      name: "not-to-unresolvable",
      severity: "error",
      comment:
        "Every import must resolve. Astro virtual modules (astro:*) are resolved by Astro at build time, and the Workers runtime provides cloudflare:*.",
      from: {},
      to: { couldNotResolve: true, pathNot: "^(astro|cloudflare):" },
    },
    {
      name: "not-to-dev-dep",
      severity: "error",
      comment: "Runtime code must not depend on devDependencies.",
      from: { path: "^src/", pathNot: "\\.test\\.tsx?$" },
      to: { dependencyTypes: ["npm-dev"], dependencyTypesNot: ["type-only"] },
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: "tsconfig.json" },
    enhancedResolveOptions: {
      exportsFields: ["exports"],
      conditionNames: ["import", "require", "node", "default", "types"],
      mainFields: ["module", "main", "types", "typings"],
    },
  },
};
