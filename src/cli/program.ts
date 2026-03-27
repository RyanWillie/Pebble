import { Command } from "commander";
import pkg from "../../package.json";
import { registerInit } from "./init";
import { registerCreate } from "./create";
import { registerList } from "./list";
import { registerShow } from "./show";
import { registerUpdate } from "./update";
import { registerClose } from "./close";
import { registerDep } from "./dep";
import { registerReady } from "./ready";
import { registerLabel } from "./label";
import { registerSearch } from "./search";
import { registerClaim } from "./claim";
import { registerTree } from "./tree";

const program = new Command();

program
  .name("pb")
  .description("Pebble — a simple dependency-aware issue tracker")
  .version(pkg.version)
  .option("--json", "Output in JSON format")
  .option("--dir <path>", "Path to .pebble directory");

registerInit(program);
registerCreate(program);
registerList(program);
registerShow(program);
registerUpdate(program);
registerClose(program);
registerDep(program);
registerReady(program);
registerLabel(program);
registerSearch(program);
registerClaim(program);
registerTree(program);

export { program };
