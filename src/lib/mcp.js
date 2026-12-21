// Small stateless MCP Streamable HTTP protocol implementation. The Android
// transport authenticates before dispatching to this module.
const supportedVersions = new Set(['2025-03-26', '2025-06-18', '2025-11-25']);
const schemas = [
  { name: 'get_capabilities', description: 'Describe available Haru features, supported exports, limitations, and editing permissions.', inputSchema: { type: 'object', properties: {}, additionalProperties: false } },
  { name: 'get_scene', description: 'Read the current project name, object list and environment.', inputSchema: { type: 'object', properties: {}, additionalProperties: false } },
  { name: 'add_part', description: 'Add one supported part at the center of the current view. This modifies the open project; the user must save it.', inputSchema: { type: 'object', properties: { kind: { type: 'string', description: 'A primitive kind returned by list_parts.' } }, required: ['kind'], additionalProperties: false } },
  { name: 'list_parts', description: 'List the primitive kinds available in Haru Studio.', inputSchema: { type: 'object', properties: {}, additionalProperties: false } },
];

export function processMcpMessage(request, actions) {
  const fail = (code, message) => ({ jsonrpc: '2.0', id: request?.id ?? null, error: { code, message } });
  if (!request || typeof request !== 'object' || Array.isArray(request) || request.jsonrpc !== '2.0' || typeof request.method !== 'string' || (request.id !== undefined && request.id !== null && typeof request.id !== 'string' && typeof request.id !== 'number')) return fail(-32600, 'Invalid Request');
  if (request.id === undefined) return null; // Notifications never receive a JSON-RPC response.
  const ok = (result) => ({ jsonrpc: '2.0', id: request.id, result });
  try {
    if (request.method === 'initialize') {
      const wanted = request.params?.protocolVersion;
      return ok({ protocolVersion: supportedVersions.has(wanted) ? wanted : '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'haru-studio', version: '0.6.0-preview' }, instructions: 'Changes apply to the open Haru project and are not automatically saved.' });
    }
    if (request.method === 'ping') return ok({});
    if (request.method === 'tools/list') return ok({ tools: schemas });
    if (request.method === 'tools/call') {
      const params = request.params;
      const name = params?.name;
      const args = params?.arguments ?? {};
      if (!args || typeof args !== 'object' || Array.isArray(args)) return fail(-32602, 'Invalid tool arguments');
      if (!schemas.some((tool) => tool.name === name)) return fail(-32602, 'Unknown tool');
      if (name !== 'add_part' && Object.keys(args).length) return fail(-32602, 'Unexpected arguments');
      let result;
      if (name === 'get_capabilities') result = actions.getCapabilities();
      if (name === 'get_scene') result = actions.getScene();
      if (name === 'list_parts') result = actions.listParts();
      if (name === 'add_part') {
        if (typeof args.kind !== 'string' || args.kind.length > 64 || Object.keys(args).some((key) => key !== 'kind')) return fail(-32602, 'Invalid part kind');
        result = actions.addPart(args.kind);
      }
      return ok({ content: [{ type: 'text', text: JSON.stringify(result) }] });
    }
    return fail(-32601, 'Method not found');
  } catch (error) {
    return ok({ content: [{ type: 'text', text: String(error.message || 'Tool failed') }], isError: true });
  }
}
