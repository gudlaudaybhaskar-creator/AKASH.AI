async function runTests() {
  // Test Chat
  const chatRes = await fetch('http://localhost:3000/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages: [{ role: 'user', content: 'hello' }] })
  });
  console.log('Chat Status:', chatRes.status);
  console.log('Chat Body:', await chatRes.json());

  // Test Report
  const repRes = await fetch('http://localhost:3000/api/report', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ safetyScore: 90 })
  });
  console.log('Report Status:', repRes.status);
  console.log('Report Body:', await repRes.json());
}
runTests();
