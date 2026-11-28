import { existsSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { spawn } from 'node:child_process';
const environment = { ...process.env };
const runtime = resolve('.tools/runtime');
if (!environment.JAVA_HOME && existsSync(runtime)) {
  const localJdk = readdirSync(runtime).find((name) => name.startsWith('jdk-'));
  if (localJdk) environment.JAVA_HOME = resolve(runtime, localJdk, 'Contents/Home');
}
if (environment.JAVA_HOME) environment.PATH = `${environment.JAVA_HOME}/bin:${environment.PATH}`;
const child = spawn(process.execPath, ['node_modules/firebase-tools/lib/bin/firebase.js', ...process.argv.slice(2)], { stdio: 'inherit', env: environment });
child.on('exit', (code) => process.exit(code ?? 1));
