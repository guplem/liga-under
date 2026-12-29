// Serves the built site and a public Sheet made of memory, for the captures and the browser tests.
import { readFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import { extname, join, normalize } from 'node:path';

const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2' };
export const toCsv = (rows: readonly (readonly string[])[]): string => rows.map((row) => row.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(',')).join('\n');

export interface Backend { tabs(): Record<string, string[][]>; exec?(body: string): string | Promise<string> }

export async function serve(folder: string, backend: Backend, port = 0): Promise<{ url: string; server: Server }> {
  const server = createServer(async (request, response) => {
    const url = new URL(request.url!, 'http://local');
    try {
      if (url.pathname === '/sheet/gviz/tq') {
        const rows = backend.tabs()[url.searchParams.get('sheet') ?? ''];
        return void response.writeHead(rows ? 200 : 400, { 'content-type': 'text/csv; charset=utf-8' }).end(rows ? toCsv(rows) : 'no tab');
      }
      if (url.pathname === '/exec' && backend.exec) {
        let body = '';
        for await (const chunk of request) body += String(chunk);
        return void response.writeHead(200, { 'content-type': 'application/json' }).end(await backend.exec(body));
      }
      const path = normalize(url.pathname.endsWith('/') ? `${url.pathname}index.html` : url.pathname);
      const file = await readFile(join(folder, path));
      response.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' }).end(file);
    } catch {
      response.writeHead(404).end('not found');
    }
  });
  await new Promise<void>((done) => server.listen(port, '127.0.0.1', done));
  return { url: `http://127.0.0.1:${(server.address() as { port: number }).port}/`, server };
}
