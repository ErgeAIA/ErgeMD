use super::{count_words, decode_markdown_bytes, validate_path, validate_writable_path};
use serde::Serialize;
use std::collections::{HashMap, VecDeque};
use std::fs;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex, RwLock};
use std::time::UNIX_EPOCH;
use tauri::State;

/// 单次 IPC 返回行数上限，与项目「单次 IPC ≤1000 条」约定对齐。
pub const MAX_PAGE_LINES: usize = 1000;
/// 单次行页响应的近似字节上限；单行超长时仍至少返回一行以保证前进。
pub const MAX_PAGE_BYTES: usize = 1_000_000;
/// 版本不匹配时的错误前缀；前端据此识别过期读取/写入。
pub const STALE_VERSION_ERROR: &str = "stale document version";

#[derive(Debug, Clone, Serialize)]
pub struct DocumentMeta {
    pub doc_id: u64,
    pub path: String,
    pub encoding: String,
    pub had_errors: bool,
    pub word_count: usize,
    pub line_count: usize,
    pub byte_len: usize,
    pub version: u64,
    pub mtime: u64,
}

#[derive(Debug, Clone, Serialize)]
pub struct DocumentLinesPage {
    pub lines: Vec<String>,
    pub start_line: usize,
    pub next_line: Option<usize>,
    pub total_lines: usize,
    pub version: u64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct SearchHit {
    /// 0-based 行号（与 countLines / markdownBlocks 行号一致）
    pub line: usize,
    /// 命中开始处在该行内的字节偏移
    pub column: usize,
    /// 命中内容的 UTF-8 字节长度
    pub match_len: usize,
}

#[derive(Debug, Clone, Serialize)]
pub struct SearchDocumentResult {
    pub matches: Vec<SearchHit>,
    pub next_cursor: Option<usize>,
    /// 仅首页（cursor 为 None）返回总命中数；翻页请求不重复遍历全文计数。
    pub total_matches: Option<usize>,
    pub version: u64,
}

#[derive(Debug)]
pub struct Document {
    pub path: String,
    pub text: String,
    pub line_starts: Vec<u32>,
    pub encoding: String,
    pub had_errors: bool,
    pub word_count: usize,
    pub line_count: usize,
    pub version: u64,
    pub mtime: u64,
}

impl Document {
    fn meta(&self, doc_id: u64) -> DocumentMeta {
        DocumentMeta {
            doc_id,
            path: self.path.clone(),
            encoding: self.encoding.clone(),
            had_errors: self.had_errors,
            word_count: self.word_count,
            line_count: self.line_count,
            byte_len: self.text.len(),
            version: self.version,
            mtime: self.mtime,
        }
    }
}

/// 行起始字节偏移表，口径对齐 JS `countLines`：
/// 空串 0 行；非空文本 = 换行数 + 1。行内容口径对齐 `split(/\r?\n/)`。
pub fn build_line_starts(text: &str) -> Vec<u32> {
    if text.is_empty() {
        return Vec::new();
    }
    let mut starts = vec![0u32];
    for (i, b) in text.bytes().enumerate() {
        if b == b'\n' {
            starts.push((i + 1) as u32);
        }
    }
    starts
}

/// 读取第 `index` 行文本：去掉行尾 `\n`，若有换行则同时去掉其前 `\r`，
/// 与 JS `split(/\r?\n/)` 一致。
fn line_content<'a>(text: &'a str, starts: &[u32], index: usize) -> &'a str {
    let start = starts[index] as usize;
    let has_newline = index + 1 < starts.len();
    let mut end = if has_newline {
        starts[index + 1] as usize - 1
    } else {
        text.len()
    };
    if has_newline && end > start && text.as_bytes()[end - 1] == b'\r' {
        end -= 1;
    }
    &text[start..end]
}

/// 按 `split('\n')` 的行号语义替换闭区间 `[start_line, end_line]`，
/// 与前端 `replaceLinesByRange` 保持 1:1（越界返回 None）。
pub fn replace_lines_by_range(
    content: &str,
    start_line: i64,
    end_line: i64,
    replacement: &str,
) -> Option<String> {
    if start_line < 0 || end_line < 0 || start_line > end_line {
        return None;
    }
    let start_line = start_line as usize;
    let end_line = end_line as usize;
    let line_count = content.bytes().filter(|&b| b == b'\n').count() + 1;
    if end_line >= line_count {
        return None;
    }

    let need_next = end_line + 1 < line_count;
    let mut start_offset = 0usize;
    let mut next_offset = content.len();
    let mut current_line = 0usize;
    for (i, b) in content.bytes().enumerate() {
        if b != b'\n' {
            continue;
        }
        current_line += 1;
        if current_line == start_line {
            start_offset = i + 1;
        }
        if need_next && current_line == end_line + 1 {
            next_offset = i + 1;
            break;
        }
    }

    let before = if start_line == 0 {
        ""
    } else {
        &content[..start_offset - 1]
    };
    let after = if need_next {
        &content[next_offset..]
    } else {
        ""
    };

    let mut out = String::with_capacity(before.len() + replacement.len() + after.len() + 2);
    out.push_str(before);
    if !before.is_empty() {
        out.push('\n');
    }
    out.push_str(replacement);
    if !after.is_empty() {
        out.push('\n');
        out.push_str(after);
    }
    Some(out)
}

/// 一次搜索复用的查询匹配器：避免在逐命中循环里反复分配/计算小写查询。
struct SearchMatcher<'a> {
    needle: &'a str,
    ascii_lower: Option<Vec<u8>>,
    uncased: bool,
    unicode_lower: Vec<char>,
}

impl<'a> SearchMatcher<'a> {
    fn new(needle: &'a str) -> Self {
        if needle.is_ascii() {
            let ascii_lower = needle.bytes().map(|b| b.to_ascii_lowercase()).collect();
            return Self {
                needle,
                ascii_lower: Some(ascii_lower),
                uncased: false,
                unicode_lower: Vec::new(),
            };
        }
        // 无可变大小写字符（如 CJK/标点）：等价于精确子串查找，走标准库快速路径。
        let uncased = needle.chars().all(|c| {
            c.to_lowercase().eq(std::iter::once(c)) && c.to_uppercase().eq(std::iter::once(c))
        });
        let unicode_lower = if uncased {
            Vec::new()
        } else {
            needle.chars().flat_map(|c| c.to_lowercase()).collect()
        };
        Self {
            needle,
            ascii_lower: None,
            uncased,
            unicode_lower,
        }
    }

    fn find(&self, haystack: &str, from: usize) -> Option<(usize, usize)> {
        if self.needle.is_empty() || from >= haystack.len() {
            return None;
        }
        if let Some(lower) = self.ascii_lower.as_deref() {
            return find_ascii_ci(haystack.as_bytes(), lower, from);
        }
        if self.uncased {
            let idx = haystack[from..].find(self.needle)?;
            let start = from + idx;
            return Some((start, start + self.needle.len()));
        }

        // 其他非 ASCII 查询：按字符做 Unicode 小写匹配，保持原始字节偏移。
        let needle_lower = &self.unicode_lower;
        let mut pos = from;
        while pos < haystack.len() {
            let Some(first) = haystack[pos..].chars().next() else {
                break;
            };
            let mut hchars = haystack[pos..].chars();
            let mut n_idx = 0usize;
            let mut consumed = 0usize;
            let mut matched = false;
            let mut mismatch = false;
            while n_idx < needle_lower.len() {
                let Some(ch) = hchars.next() else {
                    break;
                };
                consumed += ch.len_utf8();
                for lc in ch.to_lowercase() {
                    if n_idx >= needle_lower.len() || lc != needle_lower[n_idx] {
                        mismatch = true;
                        break;
                    }
                    n_idx += 1;
                }
                if mismatch {
                    break;
                }
                if n_idx == needle_lower.len() {
                    matched = true;
                    break;
                }
            }
            if matched {
                return Some((pos, pos + consumed));
            }
            pos += first.len_utf8();
        }
        None
    }
}

#[inline]
fn zero_byte_mask(x: u64) -> u64 {
    const LO: u64 = 0x0101_0101_0101_0101;
    const HI: u64 = 0x8080_8080_8080_8080;
    x.wrapping_sub(LO) & !x & HI
}

/// ASCII 大小写不敏感子串查找：按 8 字节并行探测首字节（覆盖大小写），
/// 命中候选后再逐字节校验，避免 100MB 级文档逐字节循环的高耗时。
fn find_ascii_ci(hay: &[u8], needle_lower: &[u8], from: usize) -> Option<(usize, usize)> {
    let nlen = needle_lower.len();
    if nlen == 0 || from >= hay.len() || from + nlen > hay.len() {
        return None;
    }
    let first_lower = needle_lower[0];
    let first_upper = first_lower.to_ascii_uppercase();
    let lower_word = (first_lower as u64) * 0x0101_0101_0101_0101;
    let upper_word = (first_upper as u64) * 0x0101_0101_0101_0101;
    let mut i = from;
    while i + 8 <= hay.len() {
        let word = u64::from_le_bytes(hay[i..i + 8].try_into().unwrap());
        let mut mask = zero_byte_mask(word ^ lower_word);
        if first_upper != first_lower {
            mask |= zero_byte_mask(word ^ upper_word);
        }
        if mask != 0 {
            let offset = (mask.trailing_zeros() / 8) as usize;
            let candidate = i + offset;
            if candidate + nlen <= hay.len() {
                let mut ok = true;
                for k in 1..nlen {
                    if hay[candidate + k].to_ascii_lowercase() != needle_lower[k] {
                        ok = false;
                        break;
                    }
                }
                if ok {
                    return Some((candidate, candidate + nlen));
                }
            }
            i = candidate + 1;
        } else {
            i += 8;
        }
    }
    while i + nlen <= hay.len() {
        if hay[i].to_ascii_lowercase() == first_lower {
            let mut ok = true;
            for k in 1..nlen {
                if hay[i + k].to_ascii_lowercase() != needle_lower[k] {
                    ok = false;
                    break;
                }
            }
            if ok {
                return Some((i, i + nlen));
            }
        }
        i += 1;
    }
    None
}

fn mtime_millis(path: &str) -> u64 {
    fs::metadata(path)
        .ok()
        .and_then(|m| m.modified().ok())
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

type SharedDocument = Arc<RwLock<Document>>;

/// 进程内文档会话：Rust 持有解码后的全文与行索引，前端按页读取/搜索/范围编辑。
#[derive(Clone, Default)]
pub struct DocumentStore {
    next_id: Arc<AtomicU64>,
    docs: Arc<Mutex<HashMap<u64, SharedDocument>>>,
}

impl DocumentStore {
    pub fn new() -> Self {
        Self::default()
    }

    fn lock_docs(&self) -> Result<std::sync::MutexGuard<'_, HashMap<u64, SharedDocument>>, String> {
        self.docs
            .lock()
            .map_err(|_| "Document store lock failed".to_string())
    }

    fn get_doc(&self, doc_id: u64) -> Result<SharedDocument, String> {
        self.lock_docs()?
            .get(&doc_id)
            .cloned()
            .ok_or_else(|| "Document not found".to_string())
    }

    /// 同步打开文档（命令层用 spawn_blocking 包裹）。
    pub fn open_sync(&self, path: &str) -> Result<DocumentMeta, String> {
        validate_path(path)?;
        let bytes = fs::read(path).map_err(|e| format!("Failed to read file: {}", e))?;
        if bytes.len() > u32::MAX as usize {
            return Err("File too large for document session".to_string());
        }
        let (text, encoding, had_errors) = decode_markdown_bytes(&bytes);
        let line_starts = build_line_starts(&text);
        let line_count = line_starts.len();
        let word_count = count_words(&text);
        let doc = Document {
            path: path.to_string(),
            text,
            line_starts,
            encoding: encoding.to_string(),
            had_errors,
            word_count,
            line_count,
            version: 1,
            mtime: mtime_millis(path),
        };
        let doc_id = self.next_id.fetch_add(1, Ordering::Relaxed) + 1;
        let meta = doc.meta(doc_id);
        self.lock_docs()?.insert(doc_id, Arc::new(RwLock::new(doc)));
        Ok(meta)
    }

    pub fn close_sync(&self, doc_id: u64) -> Result<(), String> {
        self.lock_docs()?.remove(&doc_id);
        Ok(())
    }

    /// 外部文件改动后重载同一会话：保持 doc_id 不变，版本号递增使旧分页/搜索结果失效。
    pub fn reload_sync(
        &self,
        doc_id: u64,
        expected_version: Option<u64>,
    ) -> Result<DocumentMeta, String> {
        let doc_arc = self.get_doc(doc_id)?;
        let mut doc = doc_arc
            .write()
            .map_err(|_| "Document lock failed".to_string())?;
        if let Some(expected) = expected_version {
            if expected != doc.version {
                return Err(format!(
                    "{}: expected {}, got {}",
                    STALE_VERSION_ERROR, expected, doc.version
                ));
            }
        }
        validate_path(&doc.path)?;
        let bytes = fs::read(&doc.path).map_err(|e| format!("Failed to read file: {}", e))?;
        if bytes.len() > u32::MAX as usize {
            return Err("File too large for document session".to_string());
        }
        let (text, encoding, had_errors) = decode_markdown_bytes(&bytes);
        let line_starts = build_line_starts(&text);
        let line_count = line_starts.len();
        let word_count = count_words(&text);
        let mtime = mtime_millis(&doc.path);
        doc.text = text;
        doc.line_starts = line_starts;
        doc.encoding = encoding.to_string();
        doc.had_errors = had_errors;
        doc.line_count = line_count;
        doc.word_count = word_count;
        doc.version += 1;
        doc.mtime = mtime;
        Ok(doc.meta(doc_id))
    }

    pub fn read_lines_sync(
        &self,
        doc_id: u64,
        start_line: i64,
        limit: Option<usize>,
        expected_version: Option<u64>,
    ) -> Result<DocumentLinesPage, String> {
        if start_line < 0 {
            return Err("Invalid start line".to_string());
        }
        let doc_arc = self.get_doc(doc_id)?;
        let doc = doc_arc
            .read()
            .map_err(|_| "Document lock failed".to_string())?;
        if let Some(expected) = expected_version {
            if expected != doc.version {
                return Err(format!(
                    "{}: expected {}, got {}",
                    STALE_VERSION_ERROR, expected, doc.version
                ));
            }
        }
        let limit = limit.unwrap_or(MAX_PAGE_LINES).clamp(1, MAX_PAGE_LINES);
        let total = doc.line_count;
        let start = (start_line as usize).min(total);
        let mut lines: Vec<String> = Vec::new();
        let mut bytes = 0usize;
        let mut index = start;
        while index < total && lines.len() < limit {
            let line = line_content(&doc.text, &doc.line_starts, index);
            if !lines.is_empty() && bytes + line.len() > MAX_PAGE_BYTES {
                break;
            }
            bytes += line.len() + 1;
            lines.push(line.to_string());
            index += 1;
        }
        let next_line = if index < total { Some(index) } else { None };
        Ok(DocumentLinesPage {
            lines,
            start_line: start,
            next_line,
            total_lines: total,
            version: doc.version,
        })
    }

    pub fn replace_lines_sync(
        &self,
        doc_id: u64,
        start_line: i64,
        end_line: i64,
        replacement: &str,
        expected_version: Option<u64>,
    ) -> Result<DocumentMeta, String> {
        let doc_arc = self.get_doc(doc_id)?;
        let mut doc = doc_arc
            .write()
            .map_err(|_| "Document lock failed".to_string())?;
        if let Some(expected) = expected_version {
            if expected != doc.version {
                return Err(format!(
                    "{}: expected {}, got {}",
                    STALE_VERSION_ERROR, expected, doc.version
                ));
            }
        }
        validate_writable_path(&doc.path)?;
        let new_text = replace_lines_by_range(&doc.text, start_line, end_line, replacement)
            .ok_or_else(|| "Line range out of bounds".to_string())?;
        fs::write(&doc.path, new_text.as_bytes())
            .map_err(|e| format!("Failed to write file: {}", e))?;

        let line_starts = build_line_starts(&new_text);
        let line_count = line_starts.len();
        let word_count = count_words(&new_text);
        doc.text = new_text;
        doc.line_starts = line_starts;
        doc.line_count = line_count;
        doc.word_count = word_count;
        doc.version += 1;
        doc.mtime = mtime_millis(&doc.path);
        Ok(doc.meta(doc_id))
    }

    pub fn search_sync(
        &self,
        doc_id: u64,
        query: &str,
        cursor: Option<usize>,
        limit: Option<usize>,
        expected_version: Option<u64>,
    ) -> Result<SearchDocumentResult, String> {
        let doc_arc = self.get_doc(doc_id)?;
        let doc = doc_arc
            .read()
            .map_err(|_| "Document lock failed".to_string())?;
        if let Some(expected) = expected_version {
            if expected != doc.version {
                return Err(format!(
                    "{}: expected {}, got {}",
                    STALE_VERSION_ERROR, expected, doc.version
                ));
            }
        }
        let include_total = cursor.is_none();
        if query.is_empty() || doc.text.is_empty() {
            return Ok(SearchDocumentResult {
                matches: Vec::new(),
                next_cursor: None,
                total_matches: include_total.then_some(0),
                version: doc.version,
            });
        }
        let matcher = SearchMatcher::new(query);
        let limit = limit.unwrap_or(MAX_PAGE_LINES).clamp(1, MAX_PAGE_LINES);
        let mut from = cursor.unwrap_or(0).min(doc.text.len());
        while from < doc.text.len() && !doc.text.is_char_boundary(from) {
            from += 1;
        }

        let mut matches: Vec<SearchHit> = Vec::new();
        let mut total = 0usize;
        let mut page_end_cursor: Option<usize> = None;
        while let Some((start, end)) = matcher.find(&doc.text, from) {
            if end <= from {
                break;
            }
            total += 1;
            if matches.len() < limit {
                let line = doc
                    .line_starts
                    .partition_point(|&st| st as usize <= start)
                    .saturating_sub(1);
                let line_start = doc.line_starts.get(line).map(|&v| v as usize).unwrap_or(0);
                matches.push(SearchHit {
                    line,
                    column: start.saturating_sub(line_start),
                    match_len: end.saturating_sub(start),
                });
                from = end;
                if matches.len() == limit {
                    page_end_cursor = Some(from);
                    if !include_total {
                        break;
                    }
                }
            } else {
                // 首页为得到总数继续扫完剩余文本，但不再构造命中对象
                from = end;
            }
        }

        let next_cursor = if include_total {
            if total > limit {
                page_end_cursor
            } else {
                None
            }
        } else if matches.len() == limit && from < doc.text.len() {
            Some(from)
        } else {
            None
        };
        Ok(SearchDocumentResult {
            matches,
            next_cursor,
            total_matches: include_total.then_some(total),
            version: doc.version,
        })
    }

    /// 从尾部向前取一页命中（返回结果仍按文档顺序升序）。
    /// `before` 为上一批最早命中的字节位置；`next_cursor` 可继续向更早的命中去取。
    pub fn search_reverse_sync(
        &self,
        doc_id: u64,
        query: &str,
        before: Option<usize>,
        limit: Option<usize>,
        expected_version: Option<u64>,
    ) -> Result<SearchDocumentResult, String> {
        let doc_arc = self.get_doc(doc_id)?;
        let doc = doc_arc
            .read()
            .map_err(|_| "Document lock failed".to_string())?;
        if let Some(expected) = expected_version {
            if expected != doc.version {
                return Err(format!(
                    "{}: expected {}, got {}",
                    STALE_VERSION_ERROR, expected, doc.version
                ));
            }
        }
        let limit = limit.unwrap_or(MAX_PAGE_LINES).clamp(1, MAX_PAGE_LINES);
        let mut end = before.unwrap_or(doc.text.len()).min(doc.text.len());
        while end > 0 && !doc.text.is_char_boundary(end) {
            end -= 1;
        }
        if query.is_empty() || end == 0 {
            return Ok(SearchDocumentResult {
                matches: Vec::new(),
                next_cursor: None,
                total_matches: None,
                version: doc.version,
            });
        }

        let matcher = SearchMatcher::new(query);
        let slice = &doc.text[..end];
        let mut ring: VecDeque<(usize, SearchHit)> = VecDeque::with_capacity(limit);
        let mut dropped = false;
        let mut from = 0usize;
        while let Some((start, match_end)) = matcher.find(slice, from) {
            if match_end <= from {
                break;
            }
            if ring.len() == limit {
                ring.pop_front();
                dropped = true;
            }
            let line = doc
                .line_starts
                .partition_point(|&st| st as usize <= start)
                .saturating_sub(1);
            let line_start = doc.line_starts.get(line).map(|&v| v as usize).unwrap_or(0);
            ring.push_back((
                start,
                SearchHit {
                    line,
                    column: start.saturating_sub(line_start),
                    match_len: match_end - start,
                },
            ));
            from = match_end;
        }
        let next_cursor = if dropped {
            ring.front().map(|(start, _)| *start)
        } else {
            None
        };
        Ok(SearchDocumentResult {
            matches: ring.into_iter().map(|(_, hit)| hit).collect(),
            next_cursor,
            total_matches: None,
            version: doc.version,
        })
    }
}

#[tauri::command]
pub async fn open_document(
    path: String,
    state: State<'_, DocumentStore>,
) -> Result<DocumentMeta, String> {
    let store = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || store.open_sync(&path))
        .await
        .map_err(|e| format!("open_document task failed: {}", e))?
}

#[tauri::command]
pub async fn close_document(doc_id: u64, state: State<'_, DocumentStore>) -> Result<(), String> {
    let store = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || store.close_sync(doc_id))
        .await
        .map_err(|e| format!("close_document task failed: {}", e))?
}

#[tauri::command]
pub async fn reload_document(
    doc_id: u64,
    expected_version: Option<u64>,
    state: State<'_, DocumentStore>,
) -> Result<DocumentMeta, String> {
    let store = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || store.reload_sync(doc_id, expected_version))
        .await
        .map_err(|e| format!("reload_document task failed: {}", e))?
}

#[tauri::command]
pub async fn read_document_lines(
    doc_id: u64,
    start_line: i64,
    limit: Option<usize>,
    expected_version: Option<u64>,
    state: State<'_, DocumentStore>,
) -> Result<DocumentLinesPage, String> {
    let store = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        store.read_lines_sync(doc_id, start_line, limit, expected_version)
    })
    .await
    .map_err(|e| format!("read_document_lines task failed: {}", e))?
}

#[tauri::command]
pub async fn replace_document_lines(
    doc_id: u64,
    start_line: i64,
    end_line: i64,
    replacement: String,
    expected_version: Option<u64>,
    state: State<'_, DocumentStore>,
) -> Result<DocumentMeta, String> {
    let store = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        store.replace_lines_sync(doc_id, start_line, end_line, &replacement, expected_version)
    })
    .await
    .map_err(|e| format!("replace_document_lines task failed: {}", e))?
}

#[tauri::command]
pub async fn search_document(
    doc_id: u64,
    query: String,
    cursor: Option<usize>,
    limit: Option<usize>,
    expected_version: Option<u64>,
    state: State<'_, DocumentStore>,
) -> Result<SearchDocumentResult, String> {
    let store = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        store.search_sync(doc_id, &query, cursor, limit, expected_version)
    })
    .await
    .map_err(|e| format!("search_document task failed: {}", e))?
}

#[tauri::command]
pub async fn search_document_reverse(
    doc_id: u64,
    query: String,
    before: Option<usize>,
    limit: Option<usize>,
    expected_version: Option<u64>,
    state: State<'_, DocumentStore>,
) -> Result<SearchDocumentResult, String> {
    let store = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        store.search_reverse_sync(doc_id, &query, before, limit, expected_version)
    })
    .await
    .map_err(|e| format!("search_document_reverse task failed: {}", e))?
}
