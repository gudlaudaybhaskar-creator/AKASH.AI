async function check() {
  const res = await fetch('https://openrouter.ai/api/v1/models');
  const d = await res.json();
  const openrouterFree = d.data.find(m => m.id === 'openrouter/free');
  console.log('openrouter/free metadata:', JSON.stringify(openrouterFree, null, 2));

  const freeVision = d.data.filter(m => {
    const pPrompt = parseFloat(m.pricing?.prompt || '1');
    const pComp = parseFloat(m.pricing?.completion || '1');
    return pPrompt === 0 && pComp === 0 && (m.architecture?.modality || '').toLowerCase().includes('image');
  });
  console.log('Free vision models:', freeVision.map(m => m.id));
}
check().catch(console.error);
