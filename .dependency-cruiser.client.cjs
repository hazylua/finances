const base = require("./.dependency-cruiser.cjs");

const RULE = "client-code-never-reaches-server-code";
const rule = base.forbidden.find((candidate) => candidate.name === RULE);
if (!rule) {
  throw new Error(`.dependency-cruiser.cjs no longer defines ${RULE}`);
}

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [{ ...rule, severity: "error" }],
  options: { ...base.options, tsPreCompilationDeps: false },
};
