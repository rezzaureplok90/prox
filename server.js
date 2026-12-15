'use strict';

require('dotenv').config();
const net = require('net');

const LOCAL_HOST = process.env.LOCAL_HOST || '0.0.0.0';
const LOCAL_PORT = Number.parseInt(process.env.LOCAL_PORT || '443', 10);
const REMOTE_HOST = process.env.REMOTE_HOST || 'eu.rplant.xyz';
const REMOTE_PORT = Number.parseInt(process.env.REMOTE_PORT || '7170', 10);

if (!Number.isInteger(LOCAL_PORT) || LOCAL_PORT < 1 || LOCAL_PORT > 65535 ||
    !Number.isInteger(REMOTE_PORT) || REMOTE_PORT < 1 || REMOTE_PORT > 65535) {
  console.error('LOCAL_PORT and REMOTE_PORT must be valid TCP ports (1-65535).');
  process.exit(1);
}

const server = net.createServer((client) => {
  const upstream = net.createConnection({
    host: REMOTE_HOST,
    port: REMOTE_PORT,
  });

  const clientLabel = `${client.remoteAddress}:${client.remotePort}`;
  let connected = false;

  upstream.once('connect', () => {
    connected = true;
    console.log(`[connect] ${clientLabel} -> ${REMOTE_HOST}:${REMOTE_PORT}`);
    // pipe() handles backpressure in both directions.
    client.pipe(upstream);
    upstream.pipe(client);
  });

  upstream.on('error', (err) => {
    console.error(`[upstream error] ${clientLabel}: ${err.message}`);
    client.destroy();
  });

  client.on('error', (err) => {
    console.error(`[client error] ${clientLabel}: ${err.message}`);
    upstream.destroy();
  });

  client.on('close', () => {
    if (connected) console.log(`[disconnect] ${clientLabel}`);
    upstream.destroy();
  });

  upstream.on('close', () => {
    client.destroy();
  });
});

server.on('error', (err) => {
  console.error(`[listener error] ${err.message}`);
  process.exitCode = 1;
});

server.listen(LOCAL_PORT, LOCAL_HOST, () => {
  console.log(`Stratum TCP proxy listening on ${LOCAL_HOST}:${LOCAL_PORT}`);
  console.log(`Forwarding to ${REMOTE_HOST}:${REMOTE_PORT}`);
});

function shutdown() {
  console.log('Shutting down...');
  server.close(() => process.exit(0));
  server.closeAllConnections?.();
  setTimeout(() => process.exit(1), 5000).unref();
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
