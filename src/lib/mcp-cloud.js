// Cloud transport requires a trusted, separately deployed HTTPS relay.
export function relayOrigin(value) {
  let url; try { url = new URL(value); } catch { throw new Error('Enter a valid HTTPS relay origin'); }
  if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash) throw new Error('Relay must be an HTTPS origin without a path or credentials');
  return url.origin;
}
export async function sessionForToken(token) {
  if (!/^[0-9a-f]{64}$/.test(token)) throw new Error('Invalid token');
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return Array.from(new Uint8Array(bytes)).map((x) => x.toString(16).padStart(2, '0')).join('').slice(0, 32);
}
export async function connectCloudRelay(origin, token, dispatch, notify) {
  const base = relayOrigin(origin), session = await sessionForToken(token);
  const socket = new WebSocket(base.replace(/^https:/, 'wss:') + '/device');
  socket.onopen = () => socket.send(JSON.stringify({ type: 'register', session, token }));
  socket.onmessage = (event) => {
    let msg; try { msg = JSON.parse(event.data); } catch { socket.close(); return; }
    if (msg?.type === 'ready') return notify('Connected');
    if (msg?.type === 'notification') { dispatch(msg.message); return; }
    if (msg?.type === 'request' && typeof msg.id === 'string') {
      const response = dispatch(msg.message);
      if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'response', id: msg.id, message: response }));
    }
  };
  socket.onerror = () => notify('Connection failed. Check the relay and certificate.');
  socket.onclose = () => notify('Disconnected. Reconnect while Haru is in the foreground.');
  return { socket, url: `${base}/mcp/${session}` };
}
