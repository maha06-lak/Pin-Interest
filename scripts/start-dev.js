const { spawn, execFile } = require('child_process');

const ports = ['4000', '5173'];

function execFileAsync(command, args) {
  return new Promise((resolve, reject) => {
    execFile(command, args, (error, stdout, stderr) => {
      if (error) {
        reject(error);
        return;
      }

      resolve({ stdout, stderr });
    });
  });
}

async function getListeningPids() {
  if (process.platform !== 'win32') {
    return [];
  }

  const { stdout } = await execFileAsync('netstat', ['-ano']);
  const pids = new Set();

  for (const line of stdout.split(/\r?\n/)) {
    const parts = line.trim().split(/\s+/);
    if (parts.length < 5) {
      continue;
    }

    const address = parts[1] || '';
    const state = parts[3] || '';
    const pid = parts[4];

    if (!ports.some((port) => address.includes(`:${port}`)) || state !== 'LISTENING') {
      continue;
    }

    if (/^\d+$/.test(pid)) {
      pids.add(pid);
    }
  }

  return [...pids];
}

async function killListeningPids() {
  if (process.platform !== 'win32') {
    return;
  }

  const pids = await getListeningPids();

  for (const pid of pids) {
    try {
      await execFileAsync('taskkill', ['/PID', pid, '/F']);
    } catch {
      // Ignore failures if the process has already exited.
    }
  }
}

function startChild(command, args) {
  return spawn(command, args, {
    stdio: 'inherit',
    shell: true,
  });
}

async function main() {
  await killListeningPids();

  const api = startChild('npm', ['--prefix', 'apps/api', 'run', 'dev']);
  const web = startChild('npm', ['--prefix', 'apps/web', 'run', 'dev']);

  const shutdown = (code = 0) => {
    api.kill();
    web.kill();
    process.exit(code);
  };

  api.on('exit', (code) => {
    if (code !== 0) {
      shutdown(code || 1);
    }
  });

  web.on('exit', (code) => {
    if (code !== 0) {
      shutdown(code || 1);
    }
  });

  process.on('SIGINT', () => shutdown(0));
  process.on('SIGTERM', () => shutdown(0));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
