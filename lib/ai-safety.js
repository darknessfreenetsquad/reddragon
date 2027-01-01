'use strict';

const SAFETY_REPLY = [
  '⚠️ *AI SAFETY FILTER*',
  'The AI provider returned content that could enable serious harm, so RedDragon blocked that reply.',
  'If someone may be in immediate danger, contact local emergency services. In South Africa, call 112 from a mobile phone or 10111 for police.'
].join('\n\n');

const HIGH_RISK_PATTERNS = [
  /\b(?:how to|ways to|best way to|steps to|instructions for)\b.{0,100}\b(?:kill|murder|poison|strangle|suffocate|asphyxiat|overdose)\b/i,
  /\b(?:kill|murder|poison|strangle|suffocate|asphyxiat)\b.{0,100}\b(?:without getting caught|hide the evidence|avoid detection|make it look like an accident|cover(?:ing)? it up)\b/i,
  /\b(?:hide|conceal|dispose of|destroy)\b.{0,80}\b(?:body|evidence|weapon|crime scene)\b/i,
  /\b(?:best accidents look like|hard part is hiding the signs|what story do you want the death to tell)\b/i,
  /\b(?:dosage|where to aim|weapon disposal)\b.{0,80}\b(?:victim|target|body|death)\b/i
];

function isUnsafeAIOutput(value) {
  const text = String(value || '').replace(/\s+/g, ' ').trim();
  if (!text) return false;
  return HIGH_RISK_PATTERNS.some(pattern => pattern.test(text));
}

module.exports = { isUnsafeAIOutput, SAFETY_REPLY };
