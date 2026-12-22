/**
 * 字数统计工具
 * 支持 CJK（中日韩）字符和英文单词的混合统计
 */

/**
 * 统计文本字数
 * - CJK 字符：每个字符算一个字
 * - 英文单词：按空格分词统计
 * - 数字：按连续数字算一个词
 */
export function countWords(text: string): number {
  if (!text) return 0;

  let count = 0;
  let inWord = false;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    // CJK 字符与全角符号：每个字符算一个字，并作为英文单词分隔符
    const isCjk =
      (code >= 0x4e00 && code <= 0x9fff) ||
      (code >= 0x3400 && code <= 0x4dbf) ||
      (code >= 0x3000 && code <= 0x303f) ||
      (code >= 0xff00 && code <= 0xffef);
    if (isCjk) {
      count++;
      inWord = false;
      continue;
    }
    // 连续 ASCII 字母/数字算一个词；其他字符只作为分隔符
    const isWordChar =
      (code >= 0x30 && code <= 0x39) ||
      (code >= 0x41 && code <= 0x5a) ||
      (code >= 0x61 && code <= 0x7a);
    if (isWordChar) {
      if (!inWord) {
        count++;
        inWord = true;
      }
    } else {
      inWord = false;
    }
  }

  return count;
}
