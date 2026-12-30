import { cacheLife } from "next/cache";
import { type Components, MarkdownAsync } from "react-markdown";
import rehypePrettyCode, { type Options as CodeOptions } from "rehype-pretty-code";
import rehypeSlug from "rehype-slug";
import remarkGfm from "remark-gfm";

import { Picture } from "./picture";
import { SmartLink } from "./smart-link";

const code: CodeOptions = {
  theme: { light: "github-light-high-contrast", dark: "github-dark-high-contrast" },
  keepBackground: false,
};

const components: Components = {
  a: ({ href = "", children, id, className, ...rest }) =>
    // The links between a footnote and its text carry labels that have to survive.
    "data-footnote-ref" in rest || "data-footnote-backref" in rest ? (
      <a id={id} href={href} className={className} aria-label={rest["aria-label"]}>
        {children}
      </a>
    ) : (
      <SmartLink href={href}>{children}</SmartLink>
    ),
  img: ({ src, alt, title }) =>
    typeof src === "string" ? <Picture src={src} alt={alt ?? ""} title={title} /> : null,
  input: ({ checked }) => (
    <input type="checkbox" checked={checked} disabled readOnly aria-label={checked ? "Done" : "Not done yet"} />
  ),
  table: ({ children }) => (
    <div className="wide" tabIndex={0} role="region" aria-label="Table">
      <table>{children}</table>
    </div>
  ),
};

/**
 * Markdown, rendered on the server so none of this reaches the browser. HTML inside the Markdown is
 * shown as text and links can only go to web and email addresses, which are the defaults of
 * react-markdown and the reason it is safe here. The text itself is the cache key.
 */
export async function Prose({ children }: { children: string }) {
  "use cache";
  cacheLife("max");
  return (
    <div className="prose">
      <MarkdownAsync
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeSlug, [rehypePrettyCode, code]]}
        components={components}
      >
        {children}
      </MarkdownAsync>
    </div>
  );
}
