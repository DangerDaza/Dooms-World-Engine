/**
 * A line between a browser and a server that can be cut: every open
 * connection dropped and new ones refused, which is what a sleeping
 * phone's network does. (A browser's own "offline" switch leaves streams
 * that are already open running, so it can't stand in for a locked phone.)
 */

import net from 'node:net';

export async function startLine(toPort) {
    const open = new Set();
    let down = false;
    const server = net.createServer((client) => {
        if (down) { client.destroy(); return; }
        const upstream = net.connect(toPort, '127.0.0.1');
        open.add(client);
        open.add(upstream);
        const end = () => { client.destroy(); upstream.destroy(); open.delete(client); open.delete(upstream); };
        for (const s of [client, upstream]) { s.on('error', end); s.on('close', end); }
        client.pipe(upstream);
        upstream.pipe(client);
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    return {
        port: server.address().port,
        /** true: drop everything and refuse new connections. false: back to normal. */
        cut(isDown) { down = isDown; if (isDown) for (const s of [...open]) s.destroy(); },
        async close() { for (const s of [...open]) s.destroy(); await new Promise(resolve => server.close(resolve)); },
    };
}
