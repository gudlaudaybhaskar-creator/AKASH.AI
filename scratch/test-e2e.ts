import fs from 'fs';

async function runE2ETest() {
  console.log("=== LUNAVISION END-TO-END TEST ===");
  console.log("Testing against running backend on http://localhost:5000\n");

  const imagePath = "C:\\Users\\91797\\Downloads\\LunaVision_cleaned\\LunaVision\\data\\lunar\\raw\\chandrayan img.png";
  
  // Read a real image to base64
  let imageBase64;
  try {
    const file = fs.readFileSync(imagePath);
    imageBase64 = file.toString('base64');
  } catch (err) {
    console.warn("Could not read image file, using a minimal dummy base64 string instead");
    imageBase64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";
  }

  // 1. Test Analysis
  console.log("-> 1. Testing POST /api/analyse...");
  const analyzeRes = await fetch("http://localhost:5000/api/analyse", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ imageBase64: imageBase64 })
  });

  if (!analyzeRes.ok) {
    const errText = await analyzeRes.text();
    throw new Error(`Analysis failed with status ${analyzeRes.status}: ${errText}`);
  }

  const analysisResult = await analyzeRes.json();
  console.log("   [SUCCESS] Analysis completed.");
  console.log(`   Recommendation: ${analysisResult.recommendedZone}`);
  console.log(`   Safety Score: ${analysisResult.safetyScore}\n`);

  // 2. Test Routes
  console.log("-> 2. Testing POST /api/routes...");
  const routeRes = await fetch("http://localhost:5000/api/routes", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ targetX: 0.28, targetY: 0.30, analysis: analysisResult })
  });

  if (!routeRes.ok) {
    throw new Error(`Routes failed with status ${routeRes.status}`);
  }

  const routeResult = await routeRes.json();
  console.log("   [SUCCESS] Routes generated.");
  console.log(`   Recommended Route: ${routeResult.recommendedRouteId}`);
  console.log(`   Total Routes: ${routeResult.routes.length}\n`);

  // 3. Test Report
  console.log("-> 3. Testing POST /api/report...");
  const reportRes = await fetch("http://localhost:5000/api/report", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ 
      ...analysisResult, 
      targetPin: { x: 0.28, y: 0.30 },
      selectedRoute: routeResult.routes[0]
    })
  });

  if (!reportRes.ok) {
    throw new Error(`Report failed with status ${reportRes.status}`);
  }

  const reportResult = await reportRes.json();
  console.log("   [SUCCESS] Report generated.");
  console.log(`   Mission ID: ${reportResult.missionId}`);
  console.log(`   Summary Length: ${reportResult.missionSummary.length} characters\n`);

  // 4. Test Chat
  console.log("-> 4. Testing POST /api/chat...");
  const chatRes = await fetch("http://localhost:5000/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ 
      messages: [{ role: "user", content: "Explain the crater density." }],
      context: analysisResult
    })
  });

  if (!chatRes.ok) {
    throw new Error(`Chat failed with status ${chatRes.status}`);
  }

  const chatResult = await chatRes.json();
  console.log("   [SUCCESS] AI Chat responded.");
  console.log(`   AI Message: "${chatResult.message}"\n`);

  console.log("=== END-TO-END TEST SUCCESSFUL ===");
}

runE2ETest().catch(err => {
  console.error("\n=== END-TO-END TEST FAILED ===");
  console.error(err);
  process.exit(1);
});
