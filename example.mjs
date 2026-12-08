// jsonl-log example — run with `node example.mjs` or `npm run demo`.

import { createLogger } from './index.mjs';

const log = createLogger({ dir: './demo-logs', level: 'debug', maxFiles: 7, console: true });

log.debug('server starting', { port: 3000, env: 'development' });
log.info('user signed in', { userId: 'u_42', method: 'email' });
log.warn('slow query detected', { ms: 812, table: 'orders' });
log.error('payment failed', { orderId: 'ord_101', reason: 'card_declined' });

log.close();
console.log('\nWrote demo logs to ./demo-logs — try:');
console.log('  node cli.mjs ./demo-logs');
console.log('  node cli.mjs ./demo-logs --level warn');
console.log('  node cli.mjs ./demo-logs --grep payment --tail 1');
