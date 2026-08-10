import express from 'express';
import lunavisionRouter from '../artifacts/api-server/src/routes/lunavision';
import { ModelRegistry } from '../artifacts/api-server/src/models/ModelRegistry';

async function run() {
  await ModelRegistry.getInstance().initialize().catch(() => {});

  const app = express();
  app.use(express.json({ limit: '50mb' }));
  app.use('/api', lunavisionRouter);

  const server = app.listen(0, async () => {
    const port = (server.address() as any).port;
    console.log(`Server started on port ${port}`);

    const apiKey = process.env.OPENROUTER_API_KEY;
    if (!apiKey) {
      console.log('FAIL: OPENROUTER_API_KEY is not configured in process.env');
      server.close();
      process.exit(0);
    }

    try {
      const imgBase64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

      console.log('Testing /api/analyse...');
      const analyseRes = await fetch(`http://localhost:${port}/api/analyse`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageBase64: imgBase64 })
      });
      
      if (!analyseRes.ok) {
        console.log(`FAIL: /api/analyse returned ${analyseRes.status}: ${await analyseRes.text()}`);
      } else {
        const data = await analyseRes.json();
        console.log('PASS: /api/analyse returned JSON');
        console.log(JSON.stringify(data, null, 2));
      }

      console.log('Testing /api/chat...');
      const chatRes = await fetch(`http://localhost:${port}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: [{ role: 'user', content: 'What is the recommended landing zone?' }] })
      });

      if (!chatRes.ok) {
        console.log(`FAIL: /api/chat returned ${chatRes.status}: ${await chatRes.text()}`);
      } else {
        const data = await chatRes.json();
        console.log('PASS: /api/chat returned JSON');
        console.log(JSON.stringify(data, null, 2));
      }
    } catch (err) {
      console.error('Error during test:', err);
    } finally {
      server.close();
    }
  });
}
run();
