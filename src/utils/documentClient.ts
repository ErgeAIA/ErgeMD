import { invoke } from "@tauri-apps/api/core";

/** 单次 IPC 行数上限，与 Rust DocumentStore / 项目「单次 IPC ≤1000 条」契约对齐 */
export const DOCUMENT_LINE_PAGE_LIMIT = 1000;
const STALE_ERROR_MARKER = "stale document version";

export interface DocumentMeta {
  doc_id: number;
  path: string;
  encoding: string;
  had_errors: boolean;
  word_count: number;
  line_count: number;
  byte_len: number;
  version: number;
  mtime: number;
}

export interface DocumentLinesPage {
  lines: string[];
  start_line: number;
  next_line: number | null;
  total_lines: number;
  version: number;
}

export interface DocumentSearchHit {
  line: number;
  column: number;
  match_len: number;
}

export interface DocumentSearchPage {
  matches: DocumentSearchHit[];
  next_cursor: number | null;
  /** 仅首页（cursor/before 为空）返回总命中数；后续按需翻页为 null */
  total_matches: number | null;
  version: number;
}

export class StaleDocumentError extends Error {
  constructor() {
    super(STALE_ERROR_MARKER);
    this.name = "StaleDocumentError";
  }
}

export function isStaleDocumentError(err: unknown): boolean {
  return String(err).includes(STALE_ERROR_MARKER);
}

export async function openDocument(path: string): Promise<DocumentMeta> {
  return invoke<DocumentMeta>("open_document", { path });
}

export async function closeDocument(docId: number): Promise<void> {
  await invoke("close_document", { docId });
}

export async function reloadDocument(
  docId: number,
  expectedVersion?: number,
): Promise<DocumentMeta> {
  return invoke<DocumentMeta>("reload_document", {
    docId,
    expectedVersion: expectedVersion ?? null,
  });
}

export async function readDocumentLinesPage(
  docId: number,
  startLine: number,
  limit = DOCUMENT_LINE_PAGE_LIMIT,
  expectedVersion?: number,
): Promise<DocumentLinesPage> {
  return invoke<DocumentLinesPage>("read_document_lines", {
    docId,
    startLine,
    limit,
    expectedVersion: expectedVersion ?? null,
  });
}

function assertPageVersion(expectedVersion: number | undefined, actual: number) {
  if (expectedVersion !== undefined && actual !== expectedVersion) {
    throw new StaleDocumentError();
  }
}

/** 按页拉取一段行（单页 ≤1000 行），返回连续行数组；调用方负责限制请求总行数。 */
export async function fetchDocumentLinesRange(
  docId: number,
  startLine: number,
  count: number,
  expectedVersion?: number,
): Promise<string[]> {
  if (count <= 0) return [];
  const out: string[] = [];
  let next = startLine;
  while (out.length < count) {
    const limit = Math.min(DOCUMENT_LINE_PAGE_LIMIT, count - out.length);
    const page = await readDocumentLinesPage(docId, next, limit, expectedVersion);
    assertPageVersion(expectedVersion, page.version);
    if (page.lines.length === 0) break;
    out.push(...page.lines);
    if (page.next_line === null || page.next_line <= next) break;
    next = page.next_line;
  }
  return out;
}

/** 拉取整篇文档的行（仅用于导出等需要全量数据的旧路径兜底）。 */
export async function fetchAllDocumentLines(
  docId: number,
  expectedVersion?: number,
): Promise<string[]> {
  const out: string[] = [];
  let next = 0;
  while (true) {
    const page = await readDocumentLinesPage(
      docId,
      next,
      DOCUMENT_LINE_PAGE_LIMIT,
      expectedVersion,
    );
    assertPageVersion(expectedVersion, page.version);
    out.push(...page.lines);
    if (page.next_line === null) break;
    next = page.next_line;
  }
  return out;
}

/** 拉取整篇文档文本（行以 LF 连接，与分页解析/编辑写回的文本口径一致）。 */
export async function fetchAllDocumentText(
  docId: number,
  expectedVersion?: number,
): Promise<string> {
  const lines = await fetchAllDocumentLines(docId, expectedVersion);
  return lines.join("\n");
}

export async function replaceDocumentLines(
  docId: number,
  startLine: number,
  endLine: number,
  replacement: string,
  expectedVersion?: number,
): Promise<DocumentMeta> {
  return invoke<DocumentMeta>("replace_document_lines", {
    docId,
    startLine,
    endLine,
    replacement,
    expectedVersion: expectedVersion ?? null,
  });
}

export async function searchDocumentPage(
  docId: number,
  query: string,
  cursor: number | null,
  limit = DOCUMENT_LINE_PAGE_LIMIT,
  expectedVersion?: number,
): Promise<DocumentSearchPage> {
  return invoke<DocumentSearchPage>("search_document", {
    docId,
    query,
    cursor,
    limit,
    expectedVersion: expectedVersion ?? null,
  });
}

/** 首页搜索：一次返回首页命中（≤1000 条）与总命中数，不预取后续页。 */
export async function searchDocumentFirstPage(
  docId: number,
  query: string,
  expectedVersion?: number,
): Promise<DocumentSearchPage> {
  const page = await searchDocumentPage(
    docId,
    query,
    null,
    DOCUMENT_LINE_PAGE_LIMIT,
    expectedVersion,
  );
  assertPageVersion(expectedVersion, page.version);
  return page;
}

/** 按 cursor 顺序取下一页命中。 */
export async function searchDocumentForwardPage(
  docId: number,
  query: string,
  cursor: number,
  expectedVersion?: number,
): Promise<DocumentSearchPage> {
  const page = await searchDocumentPage(
    docId,
    query,
    cursor,
    DOCUMENT_LINE_PAGE_LIMIT,
    expectedVersion,
  );
  assertPageVersion(expectedVersion, page.version);
  return page;
}

/** 从尾部向前按页取命中（用于上一命中回绕到末尾时按需加载）。 */
export async function searchDocumentReversePage(
  docId: number,
  query: string,
  before: number | null,
  expectedVersion?: number,
): Promise<DocumentSearchPage> {
  const page = await invoke<DocumentSearchPage>("search_document_reverse", {
    docId,
    query,
    before,
    limit: DOCUMENT_LINE_PAGE_LIMIT,
    expectedVersion: expectedVersion ?? null,
  });
  assertPageVersion(expectedVersion, page.version);
  return page;
}
