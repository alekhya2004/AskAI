import { useState } from "react";
import { Play, X } from "lucide-react";

function buildPreviewHtml(lang, code) {
  const lower = lang.toLowerCase();
  if (lower === "css") {
    return `<!doctype html><html><head><style>${code}</style></head><body><div class="box">CSS Preview Box</div></body></html>`;
  }
  if (lower === "js" || lower === "javascript") {
    return `<!doctype html><html><body><div id="app"></div><script>${code}</script></body></html>`;
  }
  return code;
}

export function createMarkdownComponents(onPreview) {
  return {
    code({ className, children, ...props }) {
      const codeText = String(children).replace(/\n$/, "");
      const lang = /language-(\w+)/.exec(className || "")?.[1] || "";
      const isBlock = Boolean(className) || codeText.includes("\n");
      const canPreview = ["html", "htm", "css", "js", "javascript"].includes(
        lang.toLowerCase()
      );

      if (!isBlock) {
        return (
          <code className={className} {...props}>
            {children}
          </code>
        );
      }

      return (
        <div style={{ position: "relative", margin: "8px 0" }}>
          {canPreview && (
            <button
              type="button"
              onClick={() =>
  onPreview?.({
    lang,
    html: buildPreviewHtml(lang, codeText),
  })
}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                marginBottom: "6px",
                padding: "4px 10px",
                fontSize: "12px",
                borderRadius: "6px",
                border: "1px solid #555",
                background: "#1f2937",
                color: "#fff",
                cursor: "pointer",
              }}
            >
              <Play size={13} /> Live Preview ({lang})
            </button>
          )}
          <pre>
            <code className={className} {...props}>
              {children}
            </code>
          </pre>
        </div>
      );
    },
  };
}

export function SandboxDrawer({ preview, onClose }) {
  if (!preview) return null;

  return (
    <div
      role="dialog"
      aria-label="Live Code Preview"
      style={{
        margin: "12px 0",
        border: "1px solid #4b5563",
        borderRadius: "10px",
        overflow: "hidden",
        background: "#111827",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          padding: "8px 12px",
          background: "#1f2937",
          color: "#f9fafb",
          fontSize: "13px",
        }}
      >
        <span>Live Code Sandbox ({preview.lang})</span>
        <button
          type="button"
          onClick={onClose}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "4px",
            background: "transparent",
            border: "none",
            color: "#f9fafb",
            cursor: "pointer",
          }}
        >
          <X size={15} /> Close
        </button>
      </div>
      <iframe
        title="Code Sandbox Output"
        sandbox="allow-scripts"
        srcDoc={preview.html}
        style={{
          width: "100%",
          height: "260px",
          border: "none",
          background: "#ffffff",
          display: "block",
        }}
      />
    </div>
  );
}

export function useCodeSandbox() {
  const [preview, setPreview] = useState(null);
  return {
    preview,
    closePreview: () => setPreview(null),
    markdownComponents: createMarkdownComponents(setPreview),
  };
}