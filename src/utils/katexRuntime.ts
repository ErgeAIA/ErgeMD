import "katex/dist/katex.min.css";
import rehypeKatex from "rehype-katex";
import remarkMath from "remark-math";

export type KatexRuntime = {
  remarkMath: typeof remarkMath;
  rehypeKatex: typeof rehypeKatex;
};

export default {
  remarkMath,
  rehypeKatex,
} satisfies KatexRuntime;
