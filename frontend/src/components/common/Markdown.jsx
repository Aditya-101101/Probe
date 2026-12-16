import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

const EXTERNAL_LINK_COMPONENTS = {
  a: ({ node, ...props }) => (
    <a {...props} target="_blank" rel="noopener noreferrer" />
  ),
};

export default function Markdown({
  children,
  components,
  rehypePlugins,
  externalLinks = true,
}) {
  const resolvedComponents = components
    ? externalLinks
      ? { ...EXTERNAL_LINK_COMPONENTS, ...components }
      : components
    : externalLinks
      ? EXTERNAL_LINK_COMPONENTS
      : undefined;

  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      rehypePlugins={rehypePlugins}
      components={resolvedComponents}
    >
      {children}
    </ReactMarkdown>
  );
}
