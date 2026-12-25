import { config } from 'dotenv';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { getBackendConfig } from './config';
import { createApp } from './app';

const localEnvPath = resolve(process.cwd(), '.env');
const workspaceEnvPath = resolve(process.cwd(), '..', '..', '.env');
config({ path: existsSync(localEnvPath) ? localEnvPath : workspaceEnvPath });

const backendConfig = getBackendConfig();

createApp(backendConfig).listen(backendConfig.port, '0.0.0.0', () => {
  console.log(`CV API listening on port ${backendConfig.port}`);
});
