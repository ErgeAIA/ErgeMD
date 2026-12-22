use ergemd_lib::commands::{count_lines, count_words, is_cjk};

#[test]
fn counts_english_words() {
    assert_eq!(count_words("hello world rust"), 3);
}

#[test]
fn counts_cjk_chars_as_words() {
    assert_eq!(count_words("你好世界"), 4);
}

#[test]
fn mixes_cjk_and_english() {
    // CJK 4 字 + English 2 words = 6
    assert_eq!(count_words("Hello 你好 World 世界"), 6);
}

#[test]
fn empty_string_zero() {
    assert_eq!(count_words(""), 0);
}

#[test]
fn whitespace_only_string_zero() {
    assert_eq!(count_words("   \n\t  "), 0);
}

#[test]
fn parity_with_frontend_display_rules() {
    // 与 src/utils/wordCount.test.ts 的 SAMPLES 一一对应（跨语言口径门禁）
    let cases: [(&str, usize); 20] = [
        ("", 0),
        ("hello world", 2),
        ("hello-world", 2),
        ("foo_bar baz", 3),
        ("123 456", 2),
        ("a1b2c3", 1),
        ("hello,world!", 2),
        ("你好世界", 4),
        ("你好 world", 3),
        ("ＡＢＣ", 3),
        ("café", 1),
        ("😀 emoji", 1),
        ("A\r\nB\nC", 3),
        ("\u{3000}\u{3001}\u{303f}", 3),
        ("\u{ff01}\u{ff21}", 2),
        ("\u{f900}", 0),
        ("node.js v2.0", 4),
        ("中文123英文abc", 6),
        (" \t\n ", 0),
        ("한글 test", 1),
    ];
    for (sample, expected) in cases {
        assert_eq!(count_words(sample), expected, "sample={sample:?}");
    }
}

#[test]
fn count_lines_matches_count_lines_semantics() {
    assert_eq!(count_lines(""), 0);
    assert_eq!(count_lines("a"), 1);
    assert_eq!(count_lines("a\n"), 2);
    assert_eq!(count_lines("a\r\nb\r\n"), 3);
    assert_eq!(count_lines("\n\n"), 3);
}

#[test]
fn is_cjk_recognizes_main_ranges() {
    // CJK Unified Ideographs
    assert!(is_cjk('中'));
    // CJK Extension A
    assert!(is_cjk('\u{3400}'));
    // CJK Compatibility Ideographs
    assert!(is_cjk('\u{F900}'));
    // 负例
    assert!(!is_cjk('A'));
    assert!(!is_cjk('1'));
}
