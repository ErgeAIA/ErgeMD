use ergemd_lib::commands::document::{
    build_line_starts, replace_lines_by_range, DocumentStore, MAX_PAGE_LINES, STALE_VERSION_ERROR,
};
use std::fs;
use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};

static NEXT_TEMP: AtomicU64 = AtomicU64::new(0);

struct TempDoc {
    path: PathBuf,
    store: DocumentStore,
}

impl TempDoc {
    fn new(name: &str, content: &str) -> Self {
        let id = NEXT_TEMP.fetch_add(1, Ordering::Relaxed);
        let path = std::env::temp_dir().join(format!(
            "ergemd-doc-session-{}-{}-{}.md",
            std::process::id(),
            name,
            id
        ));
        fs::write(&path, content).expect("write temp doc");
        Self {
            path,
            store: DocumentStore::new(),
        }
    }

    fn path_str(&self) -> String {
        self.path.to_string_lossy().to_string()
    }

    fn open(&self) -> ergemd_lib::commands::document::DocumentMeta {
        self.store
            .open_sync(&self.path_str())
            .expect("open document")
    }
}

impl Drop for TempDoc {
    fn drop(&mut self) {
        let _ = fs::remove_file(&self.path);
    }
}

#[test]
fn line_starts_match_count_lines_semantics() {
    assert!(build_line_starts("").is_empty());
    assert_eq!(build_line_starts("a").len(), 1);
    assert_eq!(build_line_starts("a\n").len(), 2);
    assert_eq!(build_line_starts("a\nb").len(), 2);
    assert_eq!(build_line_starts("a\r\nb\r\n").len(), 3);
    assert_eq!(build_line_starts("\n\n").len(), 3);
    assert_eq!(build_line_starts("a\rb").len(), 1);
}

#[test]
fn open_and_read_lines_strips_crlf_like_js_split() {
    let temp = TempDoc::new("crlf", "first\r\nsecond\nthird\r\n");
    let meta = temp.open();
    assert_eq!(meta.line_count, 4);
    assert_eq!(meta.version, 1);
    let page = temp
        .store
        .read_lines_sync(meta.doc_id, 0, None, Some(meta.version))
        .unwrap();
    assert_eq!(page.lines, vec!["first", "second", "third", ""]);
    assert_eq!(page.next_line, None);
    assert_eq!(page.total_lines, 4);
}

#[test]
fn read_lines_handles_empty_document() {
    let temp = TempDoc::new("empty", "");
    let meta = temp.open();
    assert_eq!(meta.line_count, 0);
    assert_eq!(meta.word_count, 0);
    let page = temp
        .store
        .read_lines_sync(meta.doc_id, 0, Some(10), None)
        .unwrap();
    assert!(page.lines.is_empty());
    assert_eq!(page.next_line, None);
}

#[test]
fn read_lines_paginates_and_clamps_limit() {
    let content = (0..2500)
        .map(|i| format!("line-{i}"))
        .collect::<Vec<_>>()
        .join("\n");
    let temp = TempDoc::new("paging", &content);
    let meta = temp.open();
    assert_eq!(meta.line_count, 2500);

    let first = temp
        .store
        .read_lines_sync(meta.doc_id, 0, Some(1000), Some(1))
        .unwrap();
    assert_eq!(first.lines.len(), 1000);
    assert_eq!(first.lines[0], "line-0");
    assert_eq!(first.lines[999], "line-999");
    assert_eq!(first.next_line, Some(1000));

    // 超过上限的 limit 被夹到 MAX_PAGE_LINES
    let second = temp
        .store
        .read_lines_sync(meta.doc_id, 1000, Some(9999), Some(1))
        .unwrap();
    assert_eq!(second.lines.len(), MAX_PAGE_LINES);
    assert_eq!(second.next_line, Some(2000));

    let last = temp
        .store
        .read_lines_sync(meta.doc_id, 2000, Some(1000), Some(1))
        .unwrap();
    assert_eq!(last.lines.len(), 500);
    assert_eq!(last.next_line, None);
}

#[test]
fn read_lines_respects_byte_cap_but_always_advances() {
    let long_line = "x".repeat(400_000);
    let content = (0..10)
        .map(|_| long_line.as_str())
        .collect::<Vec<_>>()
        .join("\n");
    let temp = TempDoc::new("bytes", &content);
    let meta = temp.open();
    let page = temp
        .store
        .read_lines_sync(meta.doc_id, 0, Some(1000), Some(1))
        .unwrap();
    // 1MB 上限：每行 400KB，最多返回 3 行（也不超 MAX_PAGE_LINES）
    assert!(page.lines.len() >= 1 && page.lines.len() < 10);
    assert_eq!(page.lines[0].len(), 400_000);
    assert_eq!(page.next_line, Some(page.lines.len()));
}

#[test]
fn replace_lines_parity_edge_cases() {
    // 直接对照 quickEditLines.ts 的 split("\n") + join 语义
    let cases: [(&str, i64, i64, &str, Option<&str>); 8] = [
        ("a\nb\nc", 1, 1, "X", Some("a\nX\nc")),
        ("a\nb\nc", 0, 0, "X", Some("X\nb\nc")),
        ("a\nb\nc", 2, 2, "X", Some("a\nb\nX")),
        ("a\nb\nc", 0, 2, "X", Some("X")),
        ("", 0, 0, "X", Some("X")),
        ("a\nb\n", 1, 1, "X", Some("a\nX")),
        ("a\nb\nc", -1, 1, "X", None),
        ("a\nb\nc", 1, 9, "X", None),
    ];
    for (content, start, end, replacement, expected) in cases {
        assert_eq!(
            replace_lines_by_range(content, start, end, replacement).as_deref(),
            expected,
            "content={content:?} range={start}..{end}"
        );
    }
}

#[test]
fn replace_lines_writes_file_and_bumps_version() {
    let temp = TempDoc::new("replace", "one\ntwo\nthree\n");
    let meta = temp.open();
    let updated = temp
        .store
        .replace_lines_sync(meta.doc_id, 1, 1, "TWO", Some(meta.version))
        .unwrap();
    assert_eq!(updated.version, 2);
    assert_eq!(updated.line_count, 4);
    assert_eq!(fs::read_to_string(&temp.path).unwrap(), "one\nTWO\nthree\n");

    let lines = temp
        .store
        .read_lines_sync(meta.doc_id, 0, None, Some(2))
        .unwrap();
    assert_eq!(lines.lines, vec!["one", "TWO", "three", ""]);
}

#[test]
fn replace_lines_stale_version_is_rejected_without_writing() {
    let temp = TempDoc::new("stale", "a\nb");
    let meta = temp.open();
    temp.store
        .replace_lines_sync(meta.doc_id, 0, 0, "A", Some(meta.version))
        .unwrap();
    let err = temp
        .store
        .replace_lines_sync(meta.doc_id, 0, 0, "B", Some(meta.version))
        .unwrap_err();
    assert!(err.starts_with(STALE_VERSION_ERROR), "{err}");
    assert_eq!(fs::read_to_string(&temp.path).unwrap(), "A\nb");
}

#[test]
fn replace_lines_out_of_bounds_is_rejected_without_writing() {
    let temp = TempDoc::new("oob", "a\nb");
    let meta = temp.open();
    let err = temp
        .store
        .replace_lines_sync(meta.doc_id, 5, 5, "X", Some(meta.version))
        .unwrap_err();
    assert!(err.contains("out of bounds"), "{err}");
    assert_eq!(fs::read_to_string(&temp.path).unwrap(), "a\nb");
    let meta_after = temp
        .store
        .read_lines_sync(meta.doc_id, 0, None, Some(1))
        .unwrap();
    assert_eq!(meta_after.version, 1);
}

#[test]
fn search_is_case_insensitive_non_overlapping_and_paged() {
    let temp = TempDoc::new("search", "Alpha alpha ALPHA\nbeta\n中文中文\n");
    let meta = temp.open();

    let page = temp
        .store
        .search_sync(meta.doc_id, "alpha", None, Some(2), Some(1))
        .unwrap();
    assert_eq!(page.matches.len(), 2);
    assert_eq!(page.matches[0].line, 0);
    assert_eq!(page.matches[0].column, 0);
    assert_eq!(page.matches[0].match_len, 5);
    assert_eq!(page.matches[1].column, 6);
    assert_eq!(page.total_matches, Some(3));
    assert!(page.next_cursor.is_some());

    let rest = temp
        .store
        .search_sync(meta.doc_id, "alpha", page.next_cursor, Some(10), Some(1))
        .unwrap();
    assert_eq!(rest.matches.len(), 1);
    assert_eq!(rest.matches[0].column, 12);
    assert_eq!(rest.next_cursor, None);
    assert_eq!(rest.total_matches, None);

    let cjk = temp
        .store
        .search_sync(meta.doc_id, "中文", None, Some(10), Some(1))
        .unwrap();
    assert_eq!(cjk.matches.len(), 2);
    assert_eq!(cjk.matches[0].line, 2);
    assert_eq!(cjk.matches[0].column, 0);
    assert_eq!(cjk.matches[1].column, 6);
    assert_eq!(cjk.total_matches, Some(2));

    // 不重叠：aaaa 中搜索 aa 得到 2 个而不是 3 个
    let temp2 = TempDoc::new("overlap", "aaaa");
    let meta2 = temp2.open();
    let hits = temp2
        .store
        .search_sync(meta2.doc_id, "aa", None, Some(10), None)
        .unwrap();
    assert_eq!(hits.matches.len(), 2);
    assert_eq!(hits.total_matches, Some(2));

    // 命中数刚好等于页上限时返回总数且无需继续翻页
    let exact = temp2
        .store
        .search_sync(meta2.doc_id, "aa", None, Some(2), None)
        .unwrap();
    assert_eq!(exact.matches.len(), 2);
    assert_eq!(exact.total_matches, Some(2));
    assert_eq!(exact.next_cursor, None);

    let empty = temp
        .store
        .search_sync(meta.doc_id, "", None, Some(10), Some(1))
        .unwrap();
    assert!(empty.matches.is_empty());
    assert_eq!(empty.next_cursor, None);
    assert_eq!(empty.total_matches, Some(0));
}

#[test]
fn search_ascii_handles_word_boundaries_and_mixed_case() {
    let temp = TempDoc::new("swar", "xxAbCdef 123ABCdef\nzzz section 30000\n");
    let meta = temp.open();
    let hits = temp
        .store
        .search_sync(meta.doc_id, "abcDEF", None, Some(10), None)
        .unwrap();
    assert_eq!(hits.matches.len(), 2);
    assert_eq!(hits.total_matches, Some(2));
    assert_eq!(hits.matches[0].line, 0);
    assert_eq!(hits.matches[0].column, 2);
    assert_eq!(hits.matches[1].line, 0);
    assert_eq!(hits.matches[1].column, 12);

    let numeric = temp
        .store
        .search_sync(meta.doc_id, "SECTION 30000", None, Some(10), None)
        .unwrap();
    assert_eq!(numeric.matches.len(), 1);
    assert_eq!(numeric.total_matches, Some(1));
    assert_eq!(numeric.matches[0].line, 1);
    assert_eq!(numeric.matches[0].column, 4);
}

#[test]
fn search_reverse_pages_from_tail_without_recounting() {
    let temp = TempDoc::new("reverse", "Alpha alpha ALPHA\nbeta\n中文中文\n");
    let meta = temp.open();

    let tail = temp
        .store
        .search_reverse_sync(meta.doc_id, "alpha", None, Some(2), Some(1))
        .unwrap();
    assert_eq!(tail.matches.len(), 2);
    assert_eq!(tail.matches[0].column, 6);
    assert_eq!(tail.matches[1].column, 12);
    assert_eq!(tail.total_matches, None);
    assert!(tail.next_cursor.is_some());

    let head = temp
        .store
        .search_reverse_sync(meta.doc_id, "alpha", tail.next_cursor, Some(2), Some(1))
        .unwrap();
    assert_eq!(head.matches.len(), 1);
    assert_eq!(head.matches[0].column, 0);
    assert_eq!(head.next_cursor, None);

    let over = temp
        .store
        .search_reverse_sync(meta.doc_id, "alpha", None, Some(10), Some(1))
        .unwrap();
    assert_eq!(over.matches.len(), 3);
    assert_eq!(over.next_cursor, None);

    let cjk = temp
        .store
        .search_reverse_sync(meta.doc_id, "中文", None, Some(1), Some(1))
        .unwrap();
    assert_eq!(cjk.matches.len(), 1);
    assert_eq!(cjk.matches[0].line, 2);
    assert_eq!(cjk.matches[0].column, 6);
    assert!(cjk.next_cursor.is_some());
}

#[test]
fn search_non_ascii_case_folding_keeps_line_offsets() {
    let temp = TempDoc::new("unicode", "前 ÄBC 后\näbc");
    let meta = temp.open();
    let hits = temp
        .store
        .search_sync(meta.doc_id, "äbc", None, Some(10), Some(1))
        .unwrap();
    assert_eq!(hits.matches.len(), 2);
    assert_eq!(hits.matches[0].line, 0);
    assert_eq!(hits.matches[0].column, "前 ".len());
    assert_eq!(hits.matches[1].line, 1);
    assert_eq!(hits.matches[1].column, 0);
}

#[test]
fn read_lines_and_search_reject_stale_version() {
    let temp = TempDoc::new("read-stale", "a\nb");
    let meta = temp.open();
    let err = temp
        .store
        .read_lines_sync(meta.doc_id, 0, None, Some(meta.version + 1))
        .unwrap_err();
    assert!(err.starts_with(STALE_VERSION_ERROR), "{err}");

    let err = temp
        .store
        .search_sync(meta.doc_id, "a", None, None, Some(meta.version + 1))
        .unwrap_err();
    assert!(err.starts_with(STALE_VERSION_ERROR), "{err}");
}

#[test]
fn reload_document_keeps_doc_id_and_bumps_version() {
    let temp = TempDoc::new("reload", "old one\nold two");
    let meta = temp.open();
    fs::write(&temp.path, "new one\nnew two\nnew three").unwrap();
    let reloaded = temp
        .store
        .reload_sync(meta.doc_id, Some(meta.version))
        .unwrap();
    assert_eq!(reloaded.doc_id, meta.doc_id);
    assert_eq!(reloaded.version, 2);
    assert_eq!(reloaded.line_count, 3);
    let lines = temp
        .store
        .read_lines_sync(meta.doc_id, 0, None, Some(2))
        .unwrap();
    assert_eq!(lines.lines, vec!["new one", "new two", "new three"]);

    // 旧版本请求已过期
    let err = temp
        .store
        .read_lines_sync(meta.doc_id, 0, None, Some(1))
        .unwrap_err();
    assert!(err.starts_with(STALE_VERSION_ERROR), "{err}");
    let err = temp.store.reload_sync(meta.doc_id, Some(1)).unwrap_err();
    assert!(err.starts_with(STALE_VERSION_ERROR), "{err}");
}

#[test]
fn large_synthetic_document_paging_search_and_edit() {
    // ~2MB 合成文档：验证多页读取、跨页搜索与范围编辑
    let line_count = 40_000usize;
    let mut content = String::new();
    for i in 0..line_count {
        if i == line_count - 1 {
            content.push_str("last line needle-token 末行");
        } else {
            content.push_str(&format!(
                "line {i:05} with some synthetic padding abcdefghijklmnopqrstuvwxyz\n"
            ));
        }
    }
    assert!(content.len() > 2_000_000);
    let temp = TempDoc::new("large", &content);
    let meta = temp.open();
    assert_eq!(meta.line_count, line_count);
    assert!(meta.byte_len > 2_000_000);

    // 分页读取前 3000 行，每页 ≤1000 行
    let mut read = 0usize;
    while read < 3000 {
        let page = temp
            .store
            .read_lines_sync(meta.doc_id, read as i64, Some(1000), Some(1))
            .unwrap();
        assert_eq!(page.lines.len(), 1000);
        read += page.lines.len();
    }
    assert_eq!(read, 3000);

    // 搜索末行唯一 token（跨过多个 1000 行分页）
    let found = temp
        .store
        .search_sync(meta.doc_id, "needle-token", None, Some(10), Some(1))
        .unwrap();
    assert_eq!(found.matches.len(), 1);
    assert_eq!(found.matches[0].line, line_count - 1);
    assert_eq!(found.total_matches, Some(1));
    assert_eq!(found.next_cursor, None);

    // 编辑末行并写盘
    let updated = temp
        .store
        .replace_lines_sync(
            meta.doc_id,
            (line_count - 1) as i64,
            (line_count - 1) as i64,
            "replaced last line",
            Some(1),
        )
        .unwrap();
    assert_eq!(updated.version, 2);
    assert_eq!(updated.line_count, line_count);
    let disk = fs::read_to_string(&temp.path).unwrap();
    assert!(disk.ends_with("replaced last line"));
}

#[test]
fn close_document_releases_session() {
    let temp = TempDoc::new("close", "a");
    let meta = temp.open();
    temp.store.close_sync(meta.doc_id).unwrap();
    let err = temp
        .store
        .read_lines_sync(meta.doc_id, 0, None, None)
        .unwrap_err();
    assert!(err.contains("not found"), "{err}");
    // 幂等关闭
    temp.store.close_sync(meta.doc_id).unwrap();
}

#[test]
fn open_rejects_parent_traversal() {
    let store = DocumentStore::new();
    let err = store
        .open_sync("../secret.md")
        .expect_err("traversal must be rejected");
    assert!(err.contains("traversal"), "{err}");
}

#[test]
fn word_count_meta_matches_display_golden_values() {
    let content = "hello-world 你好 123 \u{f900}";
    // hello(1) + world(1) + 你好(2) + 123(1) + F900 不计 = 5
    let temp = TempDoc::new("words", content);
    let meta = temp.open();
    assert_eq!(meta.word_count, 5);
    let updated = temp
        .store
        .replace_lines_sync(meta.doc_id, 0, 0, "foo bar baz", Some(1))
        .unwrap();
    assert_eq!(updated.word_count, 3);
}
