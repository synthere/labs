function countWords(text: string): number {
  const chineseChars = (text.match(/[\u4e00-\u9fff]/g) || []).length;
  const asciiWords = (text.match(/[A-Za-z0-9_]+/g) || []).length;
  return chineseChars + asciiWords;
}

export function validateTopicCount(count: number): { valid: boolean; error?: string } {
  if (count < 1 || count > 3) {
    return { valid: false, error: `Topic count must be 1-3, got ${count}` };
  }
  return { valid: true };
}

export function validateWordCount(
  text: string,
  config?: { min: number; max: number },
): { valid: boolean; count: number; error?: string } {
  const range = config ?? { min: 800, max: 1200 };
  const count = countWords(text);
  if (count < range.min || count > range.max) {
    return {
      valid: false,
      count,
      error: `Word count must be ${range.min}-${range.max}, got ${count}`,
    };
  }
  return { valid: true, count };
}

export function validateImageCount(
  count: number,
  config?: { min: number; max: number },
): { valid: boolean; error?: string } {
  const range = config ?? { min: 3, max: 5 };
  if (count < range.min || count > range.max) {
    return {
      valid: false,
      error: `Image count must be ${range.min}-${range.max}, got ${count}`,
    };
  }
  return { valid: true };
}
