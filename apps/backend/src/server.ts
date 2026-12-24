import { config } from 'dotenv';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { createApp } from './app';

const localEnvPath = resolve(process.cwd(), '.env');
const workspaceEnvPath = resolve(process.cwd(), '..', '..', '.env');
config({ path: existsSync(localEnvPath) ? localEnvPath : workspaceEnvPath });

const configuredPort = Number(process.env.PORT ?? process.env.API_PORT);
const port =
  Number.isSafeInteger(configuredPort) && configuredPort > 0 && configuredPort <= 65535
    ? configuredPort
    : 3001;

createApp().listen(port, '0.0.0.0', () => {
  console.log(`CV API listening on port ${port}`);
});
