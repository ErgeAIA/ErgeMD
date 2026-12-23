function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function replaceFencedCodeInRaw(raw: string, newCode: string): string {
  const lines = raw.split("\n");
  const openIndex = lines.findIndex((line) => /^\s*(```|~~~)/.test(line));
  if (openIndex === -1) return raw;

  let closeIndex = -1;
  for (let i = lines.length - 1; i > openIndex; i -= 1) {
    if (/^\s*(```|~~~)\s*$/.test(lines[i])) {
      closeIndex = i;
      break;
    }
  }
  if (closeIndex === -1) return raw;

  return [
    ...lines.slice(0, openIndex + 1),
    ...newCode.split("\n"),
    ...lines.slice(closeIndex),
  ].join("\n");
}

export function replaceLinkInRaw(
  raw: string,
  oldText: string,
  oldHref: string,
  newText: string,
  newHref: string,
): string {
  const direct = `[${oldText}](${oldHref})`;
  if (raw.includes(direct)) {
    return raw.replace(direct, () => `[${newText}](${newHref})`);
  }

  const pattern = new RegExp(
    `\\[${escapeRegExp(oldText)}\\]\\(${escapeRegExp(oldHref)}(\\s+(?:"[^"]*"|'[^']*'|\\([^)]*\\)))?\\)`,
  );
  return raw.replace(pattern, (_match, title: string | undefined) =>
    `[${newText}](${newHref}${title ?? ""})`,
  );
}

export function replaceImageInRaw(
  raw: string,
  oldAlt: string,
  oldSrc: string,
  newAlt: string,
  newSrc: string,
): string {
  const direct = `![${oldAlt}](${oldSrc})`;
  if (raw.includes(direct)) {
    return raw.replace(direct, () => `![${newAlt}](${newSrc})`);
  }

  const pattern = new RegExp(
    `!\\[${escapeRegExp(oldAlt)}\\]\\(${escapeRegExp(oldSrc)}(\\s+(?:"[^"]*"|'[^']*'|\\([^)]*\\)))?\\)`,
  );
  return raw.replace(pattern, (_match, title: string | undefined) =>
    `![${newAlt}](${newSrc}${title ?? ""})`,
  );
}
