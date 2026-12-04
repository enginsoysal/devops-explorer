const { StringDecoder } = require('node:string_decoder');
function redactDiagnostics(value, secrets = []) {
  let text = String(value ?? '');
  for (const secret of secrets.filter(Boolean)) for (const form of [secret, Buffer.from(':' + secret).toString('base64')]) text = text.split(form).join('[redacted]');
  return text.replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, '')
    .replace(/(authorization\s*[:=]\s*(?:bearer|basic)\s+)[^\s,"']+/gi, '$1[redacted]')
    .replace(/("(?:access_token|accessToken|refresh_token|refreshToken|client_secret)"\s*:\s*")[^"]*(")/gi, '$1[redacted]$2')
    .replace(/(https?:\/\/[^\s?]+)\?[^\s]+/g, '$1?[redacted]')
    .replace(/\r\n?/g, '\n').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '');
}
function lineOutput(onLine, secrets = []) {
  let pending = '';
  const decoder=new StringDecoder('utf8');
  function emit(text) {
    pending+=text;
    const lines=pending.split(/\r\n|\n|\r/);pending=lines.pop();
    for(const line of lines)if(line.trim())onLine?.(redactDiagnostics(line,secrets));
  }
  return {
    write(chunk) {
      emit(typeof chunk==='string'?chunk:decoder.write(chunk));
    },
    flush() {emit(decoder.end()); if (pending.trim()) onLine?.(redactDiagnostics(pending, secrets)); pending = ''; }
  };
}
class TransferLogs {
  constructor(clock = () => new Date().toISOString()) { this.clock = clock; this.sessions = new Map(); }
  start(id) { this.sessions.set(id, []); }
  append(id, text) {
    const entries = this.sessions.get(id); if (!entries || !text) return null;
    const entry = { sequence: entries.length + 1, time: this.clock(), text };
    entries.push(entry); return entry;
  }
  read(id, after = 0) {
    const entries = this.sessions.get(id);
    if (!entries) throw new Error('No diagnostic log for this transfer in the current session.');
    if (!Number.isSafeInteger(after) || after < 0) throw new Error('Invalid diagnostic cursor.');
    return { entries: entries.slice(after), cursor: entries.length };
  }
}
module.exports = { redactDiagnostics, lineOutput, TransferLogs };
