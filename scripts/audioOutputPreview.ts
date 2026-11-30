import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile, access } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { promisify } from 'node:util';
import type { Plugin } from 'vite';

const run = promisify(execFile);

/** Dev-only, read-only local bridge. This endpoint is not part of any Web build. */
export function audioOutputPreview(): Plugin {
  let compilation: Promise<string> | undefined;
  let lastResult = '', expires = 0;
  const unavailable = JSON.stringify({ available: false, deviceName: null, dataSource: null, transport: null });
  return {
    name: 'kuroning-local-audio-output',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__kuroning/audio-output', async (req, res) => {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress ?? '')) {
          res.statusCode = 403;res.end(unavailable);return;
        }
        if (req.method !== 'GET') { res.statusCode = 405;res.end(unavailable);return; }
        if (process.platform !== 'darwin') { res.end(unavailable);return; }
        try {
          if (Date.now() < expires) { res.end(lastResult);return; }
          compilation ??= (async () => {
            const source = path.resolve(__dirname, 'audio-output.c');
            const hash = createHash('sha256').update(await readFile(source)).digest('hex').slice(0, 16);
            const binary = path.join(os.tmpdir(), `kuroning-audio-output-${hash}`);
            try { await access(binary); }
            catch { await run('/usr/bin/clang', [source, '-O2', '-framework', 'CoreAudio', '-framework', 'CoreFoundation', '-o', binary], { timeout: 30000 }); }
            return binary;
          })();
          const binary = await compilation;
          const { stdout } = await run(binary, [], { timeout: 3000, maxBuffer: 8192 });
          const result = JSON.parse(stdout);
          lastResult = JSON.stringify(result);expires = Date.now() + 1000;
          res.end(lastResult);
        } catch {
          compilation = undefined;res.end(unavailable);
        }
      });
    },
  };
}
