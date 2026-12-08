import { validateWorldForgeCommand } from "./worldforge-command-database.mjs";

// Hard lock for the assistant-controlled modeler channel.
// The active work session is the preserved TEC-9 R4 project; no project/model switching.
export const WORLDFORGE_CONTROL_SCHEMA = "solo.worldforge.control/v1";
export const WORLDFORGE_LOCKED_PROJECT_ID = "tec9-r4-authored-independent-v2";
export const WORLDFORGE_LOCKED_MODEL_ID = "tec9-r4-authored-independent-v2";
export const WORLDFORGE_LOCKED_PROJECT_NAME = "TEC-9 · R4 Independent Authored Master v2";

const plain = value => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const fail = message => { throw new TypeError("WorldForge control task: " + message); };

export function validateWorldForgeControlTask(task) {
  if (!plain(task) || task.schema !== WORLDFORGE_CONTROL_SCHEMA) fail("unsupported schema");

  const allowedTaskFields = new Set(["schema", "id", "projectId", "projectName", "commands", "resetState", "export"]);
  const unknownTaskFields = Object.keys(task).filter(key => !allowedTaskFields.has(key));
  if (unknownTaskFields.length) fail("unsupported task field(s): " + unknownTaskFields.join(", "));

  if (typeof task.id !== "string" || !/^[a-z0-9][a-z0-9._-]{2,63}$/i.test(task.id)) fail("invalid id");
  if (task.projectId !== WORLDFORGE_LOCKED_PROJECT_ID) fail("project lock: assistant control is restricted to " + WORLDFORGE_LOCKED_PROJECT_ID);
  if (task.projectName !== undefined && task.projectName !== WORLDFORGE_LOCKED_PROJECT_NAME) fail("project name is locked; project switching/renaming is forbidden");
  if (task.resetState === true) fail("resetState is forbidden: the active R4 project must never be replaced with an empty scene");
  if (task.resetState !== undefined && task.resetState !== false) fail("resetState must be false");
  if (task.export === false) fail("export=false is forbidden: every accepted edit must persist to the locked project");
  if (task.export !== undefined && task.export !== true) fail("export must be true");
  if (!Array.isArray(task.commands) || task.commands.length < 1 || task.commands.length > 24) fail("commands must contain 1..24 operations");

  task.commands.forEach((command, index) => {
    if (!plain(command) || command.op !== "run_modeler_command") {
      fail("command " + index + " blocked: only run_modeler_command is allowed; direct workspace operations are forbidden");
    }
    const args = command.args === undefined ? {} : command.args;
    if (!plain(args)) fail("command " + index + " args must be an object");
    const keys = Object.keys(args);
    if (keys.length !== 1 || keys[0] !== "command" || !plain(args.command)) {
      fail("command " + index + " must contain only args.command");
    }
    try {
      validateWorldForgeCommand(args.command);
    } catch (error) {
      fail("command " + index + " rejected by modeler command database: " + error.message);
    }
  });

  return task;
}

export function validateWorldForgeProjectTaskPolicy(task) {
  const validated = validateWorldForgeControlTask(task);
  if (validated.projectId !== WORLDFORGE_LOCKED_PROJECT_ID) fail("project lock mismatch");
  return validated;
}

export function validateWorldForgeControlCommand(command, index = 0) {
  if (!plain(command) || command.op !== "run_modeler_command") {
    fail("command " + index + " blocked: only run_modeler_command is allowed");
  }
  const args = command.args === undefined ? {} : command.args;
  if (!plain(args) || Object.keys(args).length !== 1 || !plain(args.command)) {
    fail("command " + index + " must contain only args.command");
  }
  try {
    validateWorldForgeCommand(args.command);
  } catch (error) {
    fail("invalid typed modeler command: " + error.message);
  }
  return command;
}
