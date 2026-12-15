// Render common formatting as React text nodes, never as model-supplied HTML.
export function ChatText({ text }: { text: string }) {
  const lines = text.replace(/^#{1,6}\s+(.+)$/gm, "**$1**").replace(/^([ \t]*)[*-]\s+/gm, "$1• ");
  return (
    <div className="whitespace-pre-wrap [overflow-wrap:anywhere]">
      {lines.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g).map((part, i) => {
        if (part.startsWith("**") && part.endsWith("**")) return <strong key={i}>{part.slice(2,-2)}</strong>;
        if (part.startsWith("`") && part.endsWith("`")) return <code key={i}>{part.slice(1,-1)}</code>;
        if (part.startsWith("*") && part.endsWith("*") && part.length > 2) return <em key={i}>{part.slice(1,-1)}</em>;
        return part;
      })}
    </div>
  );
}
