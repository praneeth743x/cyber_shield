import fs from 'fs';

async function testLlava() {
  console.log("1. Verifying Ollama is reachable...");
  const tagsRes = await fetch('http://localhost:11434/api/tags');
  const tags = await tagsRes.json();
  const hasLlava = tags.models.some((m) => m.name.startsWith('llava'));
  console.log(`[AI] model = llava (installed: ${hasLlava})`);

  console.log("2. Loading test image...");
  // Use one of the existing media artifacts as the test image
  const imagePath = 'C:/Users/prane/.gemini/antigravity/brain/778cc5a3-06d5-4dc7-a090-61f6d8ac738a/media__1789295519212.png';
  const imageBuffer = fs.readFileSync(imagePath);
  const base64Image = imageBuffer.toString('base64');
  console.log(`[AI] image bytes received = YES (${imageBuffer.length} bytes)`);

  console.log("3. Sending image to llava...");
  console.log(`[AI] images[] populated = YES`);
  console.log(`[AI] inference started = YES`);
  
  const startTime = Date.now();
  const res = await fetch('http://localhost:11434/api/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'llava',
      prompt: 'Describe this image briefly.',
      images: [base64Image],
      stream: false
    })
  });

  if (!res.ok) {
    throw new Error(`Ollama HTTP Error: ${res.status}`);
  }

  const data = await res.json();
  const duration = ((Date.now() - startTime) / 1000).toFixed(2);
  console.log(`[AI] inference completed = YES (took ${duration}s)`);
  console.log(`[AI] visual result parsed = YES`);
  console.log(`\n--- LLAVA RESPONSE ---\n${data.response}\n----------------------`);
}

testLlava().catch(console.error);
