// Cloudflare Workers entry point. Runs the Express app via Node.js compatibility.
// @ts-expect-error - "cloudflare:node" is provided by the Workers runtime.
import { httpServerHandler } from 'cloudflare:node';
import app from '../src/app.js';

app.listen(8787);

export default httpServerHandler({ port: 8787 });
