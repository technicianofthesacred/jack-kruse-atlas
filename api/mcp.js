// POST/GET/OPTIONS /api/mcp – Sūtra Atlas's remote MCP server (stateless Streamable HTTP, no key, read-only).
//   claude mcp add --transport http sutra-atlas http://127.0.0.1:4186/api/mcp
// The protocol lives in _lib/mcp.js, the tools in _lib/tools.js, the canon queries in _lib/canon.js.
import { getCanon } from "./_lib/data.js";
import { handleMcp } from "./_lib/mcp.js";

const handle = (request) => handleMcp(request, getCanon);
export const GET = handle;
export const HEAD = handle;
export const POST = handle;
export const OPTIONS = handle;
export const DELETE = handle;
