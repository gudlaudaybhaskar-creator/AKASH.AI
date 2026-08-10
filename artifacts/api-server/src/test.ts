import express from 'express';
import lunavisionRouter from './routes/lunavision';
import { ModelRegistry } from './models/ModelRegistry';
import fs from 'fs';
import path from 'path';

async function run() {
  await ModelRegistry.getInstance().initialize().catch(() => {});

  const app = express();
  app.use(express.json({ limit: '50mb' }));
  app.use('/api', lunavisionRouter);

  const server = app.listen(0, async () => {
    const port = (server.address() as any).port;
    console.log(`Server started on port ${port}`);

    // Load API key from .env
    const envPath = path.resolve('./.env');
    if (fs.existsSync(envPath)) {
      const envFile = fs.readFileSync(envPath, 'utf-8');
      envFile.split(/\r?\n/).forEach(line => {
        if (line.startsWith('OPENROUTER_API_KEY=')) {
          process.env.OPENROUTER_API_KEY = line.substring('OPENROUTER_API_KEY='.length).trim();
        }
        if (line.startsWith('LUNAVISION_SIMULATION_MODE=')) {
          process.env.LUNAVISION_SIMULATION_MODE = line.substring('LUNAVISION_SIMULATION_MODE='.length).trim();
        }
      });
    }


    // Removed apiKey check

    try {
      const imgPath = path.resolve('C:\\Users\\91797\\.gemini\\antigravity-ide\\brain\\fbddba46-f1ca-47fd-ad6b-c3c7639b2a72\\lunar_surface_1786261303409.png');
      const imgBuffer = fs.readFileSync(imgPath);
      const imgBase64 = imgBuffer.toString('base64');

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
