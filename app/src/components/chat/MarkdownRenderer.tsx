import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import './markdown.css';

interface MarkdownRendererProps {
  content: string;
}

const THEME = {
  cyan: '#38F8FF',
  purple: '#7B61FF',
  green: '#00E5A0',
  textPrimary: '#F0F2FF',
  textSecondary: '#8892A8',
  textMuted: '#4A5068',
  bgDark: 'rgba(10,10,18,0.95)',
  borderSubtle: 'rgba(56,248,255,0.12)',
  borderHover: 'rgba(56,248,255,0.25)',
  accentBg: 'rgba(56,248,255,0.08)',
};

export default function MarkdownRenderer({ content }: MarkdownRendererProps) {
  if (!content || typeof content !== 'string') return null;

  return (
    <div className="markdown-body">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          // Inline code
          code({ className, children, ...props }) {
            const inline = !className;
            if (inline) {
              return (
                <code
                  className="inline-code"
                  style={{
                    background: 'rgba(56,248,255,0.08)',
                    color: THEME.cyan,
                    padding: '2px 6px',
                    borderRadius: '4px',
                    fontFamily: "'JetBrains Mono', monospace",
                    fontSize: '13px',
                    wordBreak: 'break-word',
                  }}
                  {...props}
                >
                  {children}
                </code>
              );
            }
            return (
              <pre
                style={{
                  background: THEME.bgDark,
                  border: `1px solid ${THEME.borderSubtle}`,
                  borderLeft: `3px solid ${THEME.cyan}`,
                  borderRadius: '8px',
                  padding: '12px 16px',
                  overflowX: 'auto',
                  margin: '8px 0',
                }}
              >
                <code
                  className={className}
                  style={{
                    background: 'transparent',
                    color: THEME.textPrimary,
                    fontFamily: "'JetBrains Mono', monospace",
                    fontSize: '13px',
                    lineHeight: 1.6,
                  }}
                  {...props}
                >
                  {children}
                </code>
              </pre>
            );
          },

          // Links
          a({ href, children }) {
            return (
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  color: THEME.cyan,
                  textDecoration: 'underline',
                  textUnderlineOffset: '2px',
                }}
              >
                {children}
              </a>
            );
          },

          // Images
          img({ src, alt }) {
            return (
              <img
                src={src}
                alt={alt || ''}
                style={{
                  maxWidth: '100%',
                  height: 'auto',
                  borderRadius: '12px',
                  border: `1px solid ${THEME.borderSubtle}`,
                  margin: '8px 0',
                }}
                loading="lazy"
              />
            );
          },

          // Blockquote
          blockquote({ children }) {
            return (
              <blockquote
                style={{
                  borderLeft: `3px solid ${THEME.purple}`,
                  paddingLeft: '12px',
                  margin: '8px 0',
                  color: THEME.textSecondary,
                  fontStyle: 'italic',
                }}
              >
                {children}
              </blockquote>
            );
          },

          // Tables
          table({ children }) {
            return (
              <div style={{ overflowX: 'auto', margin: '8px 0' }}>
                <table
                  style={{
                    width: '100%',
                    borderCollapse: 'collapse',
                    fontSize: '13px',
                  }}
                >
                  {children}
                </table>
              </div>
            );
          },
          th({ children }) {
            return (
              <th
                style={{
                  background: `linear-gradient(135deg, rgba(56,248,255,0.15), rgba(123,97,255,0.1))`,
                  color: THEME.cyan,
                  padding: '8px 12px',
                  border: `1px solid ${THEME.borderSubtle}`,
                  textAlign: 'left',
                  fontWeight: 600,
                }}
              >
                {children}
              </th>
            );
          },
          td({ children }) {
            return (
              <td
                style={{
                  padding: '8px 12px',
                  border: `1px solid rgba(56,248,255,0.06)`,
                  color: THEME.textSecondary,
                }}
              >
                {children}
              </td>
            );
          },

          // Horizontal rule
          hr() {
            return (
              <hr
                style={{
                  border: 'none',
                  borderTop: `1px solid rgba(56,248,255,0.08)`,
                  margin: '12px 0',
                }}
              />
            );
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
