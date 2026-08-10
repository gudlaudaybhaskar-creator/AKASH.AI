import fs from 'fs';
import path from 'path';

async function check() {
  const envPath = path.resolve('./artifacts/api-server/.env');
  if (!fs.existsSync(envPath)) {
    console.log('ENV LOADING: FAIL (File not found)');
    return;
  }
  
  const envFile = fs.readFileSync(envPath, 'utf-8');
  let apiKey = '';
  
  const envLoaded = envFile.split(/\r?\n/).some(line => {
    if (line.startsWith('OPENROUTER_API_KEY=')) {
      apiKey = line.substring('OPENROUTER_API_KEY='.length).trim();
      return true;
    }
    return false;
  });

  if (!envLoaded || !apiKey) {
    console.log('ENV LOADING: FAIL');
    return;
  }
  console.log('ENV LOADING: PASS');
  console.log('OPENROUTER_API_KEY loaded successfully');

  let authRes = await fetch('https://openrouter.ai/api/v1/auth/key', {
    headers: { 'Authorization': `Bearer ${apiKey}` }
  });

  if (authRes.status === 404) {
      // try the one specified in the prompt just in case
      authRes = await fetch('https://openrouter.ai/api/v1/key', {
        headers: { 'Authorization': `Bearer ${apiKey}` }
      });
  }

  if (!authRes.ok) {
    console.log('OPENROUTER AUTH: FAIL');
    console.log('KEY ACCEPTED BY OPENROUTER: NO');
    console.log(`Status: ${authRes.status}`);
  } else {
    const authData = await authRes.json();
    console.log('OPENROUTER AUTH: PASS');
    console.log('KEY ACCEPTED BY OPENROUTER: YES');
    console.log('METADATA:', JSON.stringify(authData, null, 2));
  }
}
check();
