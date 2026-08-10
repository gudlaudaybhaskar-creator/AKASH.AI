const tests = [
  { name: 'Missing imageBase64', body: {} },
  { name: 'Invalid base64 characters', body: { imageBase64: 'invalid!@#' } },
  { name: 'Invalid magic bytes', body: { imageBase64: 'YWJjZGVmZ2hpamtsbW5vcHFyc3R1dnd4eXoxMjM0NTY=' } } // Not jpeg/png/webp
];

async function runTests() {
  for (const t of tests) {
    const res = await fetch('http://localhost:3000/api/analyse', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(t.body)
    });
    const data = await res.json();
    console.log(`${t.name}: ${res.status} - ${JSON.stringify(data)}`);
  }
}
runTests();
