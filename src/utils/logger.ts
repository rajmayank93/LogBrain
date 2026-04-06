export function log(msg: string) {
  process.stderr.write(`[logbrain] ${msg}\n`);
}

export function error(msg: string) {
  process.stderr.write(`[logbrain:error] ${msg}\n`);
}
