require('dotenv').config({ path: '.env' });
async function checkModel() {
  const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY;
  if (!OPENROUTER_API_KEY) {
    console.error("No API key"); return;
  }
  const imgBase64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="; // 1x1 pixel
  const prompt = "What is this image? Reply with JSON { \"result\": \"value\" }";

  try {
    const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${OPENROUTER_API_KEY}`
      },
      body: JSON.stringify({
        model: "openrouter/free",
        response_format: { type: "json_object" },
        messages: [{
          role: "user",
          content: [
            { type: "image_url", image_url: { url: `data:image/png;base64,${imgBase64}` } },
            { type: "text", text: prompt }
          ]
        }]
      })
    });
    
    if (!res.ok) {
      console.log(`Failed! ${res.status}: ${await res.text()}`);
      return;
    }
    const data = await res.json();
    console.log("Success! Used model:", data.model);
    console.log("Response JSON:", data.choices[0].message.content);
  } catch(e) {
    console.error(e);
  }
}
checkModel();
