async function check() {
  const res = await fetch('https://openrouter.ai/api/v1/models');
  const d = await res.json();
  const freeModels = d.data.filter(m => {
    const pPrompt = parseFloat(m.pricing?.prompt || '1');
    const pComp = parseFloat(m.pricing?.completion || '1');
    return pPrompt === 0 && pComp === 0;
  });
  console.log('Total free models:', freeModels.length);
  
  const freeVision = freeModels.filter(m => {
    const mod = m.architecture?.modality || '';
    return mod.toLowerCase().includes('image') || mod.toLowerCase().includes('vision');
  });
  
  console.log('Free models with vision:');
  freeVision.forEach(m => console.log(m.id));
}
check().catch(console.error);
