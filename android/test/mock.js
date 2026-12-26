// Nachgebauter KI-Server (OpenAI-Format). Ohne CORS-Freigabe, wie bei echten Anbietern.
const http = require('http'); const log = { auth: [], cut: 0, open: 0, max: 0 };
http.createServer((q, r) => {
  if (q.url === '/log') return r.end(JSON.stringify(log));
  let b = ''; q.on('data', d => b += d); q.on('end', () => {
    log.auth.push(q.headers.authorization || '');
    if (q.url.endsWith('/models')) { r.setHeader('content-type', 'application/json'); return r.end(JSON.stringify({ data: [{ id: 'test-a' }, { id: 'test-b' }] })); }
    log.body = b; const j = JSON.parse(b), last = j.messages[j.messages.length - 1], text = typeof last.content === 'string' ? last.content : JSON.stringify(last.content).slice(0, 300);
    const arten = j.messages.flatMap(m => (Array.isArray(m.content) ? m.content : [])).filter(p => p.type !== 'text').map(p => p.type); log.arten = arten;
    if (j.model === 'gestoert' && arten.length) { r.writeHead(503, { 'content-type': 'application/json' }); return r.end(JSON.stringify({ error: { message: 'content safety screening is temporarily unavailable' } })); }
    if (j.model === 'blind' && arten.length) { r.writeHead(200, { 'content-type': 'text/event-stream' }); return r.end('data: ' + JSON.stringify({ error: { message: 'Received multimodal data but multimodal processing is not enabled.' } }) + '\n\ndata: [DONE]\n\n'); }
    r.writeHead(200, { 'content-type': 'text/event-stream' }); log.open++; log.max = Math.max(log.max, log.open);
    let gone = false; r.on('close', () => { log.open--; if (!r.writableEnded) { log.cut++; gone = true; } });
    const d = o => r.write('data: ' + JSON.stringify(o) + '\n\n');
    if (/WERKZEUG/.test(text) && last.role === 'user') { d({ choices: [{ delta: { tool_calls: [{ index: 0, id: 'c1', function: { name: 'calculator', arguments: '{"expression":"6*7"}' } }] } }] }); d({ choices: [{ delta: {}, finish_reason: 'tool_calls' }] }); r.write('data: [DONE]\n\n'); return r.end(); }
    if (/TABELLE/.test(text) && last.role === 'user') { d({ choices: [{ delta: { tool_calls: [{ index: 0, id: 'c2', function: { name: 'run_python', arguments: JSON.stringify({ code: "import helfer\nhelfer.excel('Prüfliste.xlsx', {'Prüfung': [['Nr','Anlage'],[1,'Verteiler UV1']]})\nprint('fertig')" }) } }] } }] }); d({ choices: [{ delta: {}, finish_reason: 'tool_calls' }] }); r.write('data: [DONE]\n\n'); return r.end(); }
    if (/GRUEBEL/.test(text)) for (const w of ['Ich ', 'denke ', 'nach.']) d({ choices: [{ delta: { reasoning_content: w } }] });
    const n = /LANG/.test(text) ? 45 : 8; let i = 0;
    const t = setInterval(() => { if (gone) return clearInterval(t); if (i < n) return d({ choices: [{ delta: { content: last.role === 'tool' && !i ? 'Ergebnis: ' + last.content + ' ' : 'Wört' + (i) + ' ' } }], x: i++ });
      clearInterval(t); d({ choices: [{ delta: {}, finish_reason: 'stop' }], usage: { prompt_tokens: 12, completion_tokens: n } }); r.write('data: [DONE]\n\n'); r.end(); }, /LANG/.test(text) ? 1000 : 150);
  });
}).listen(8099, '0.0.0.0');
