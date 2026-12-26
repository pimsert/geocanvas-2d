import { Fragment, type ReactNode } from 'react';
import { ExternalLink } from 'lucide-react';
import { renderSafeLatexHtml } from '../mathematics/latexSafety';
import { MANUAL_MESSAGES } from '../manual/manualMessages';
import { normalizeSearchQuery } from '../manual/manualSearch';
import type {
  ManualBlock,
  ManualInline,
  ManualListBlock,
  ManualLocale,
} from '../manual/manualTypes';

export interface ManualRendererProps {
  blocks: ManualBlock[];
  locale: ManualLocale;
  highlightQuery?: string;
  onNavigateSection: (sectionId: string) => void;
  onSwitchManualLocale: (locale: ManualLocale) => void;
}

/**
 * Safely highlight matching query substrings inside plain text using React <mark> elements.
 * Never mutates the canonical AST and never uses HTML string concatenation.
 */
function renderHighlightedText(text: string, normalizedQuery: string): ReactNode {
  if (!normalizedQuery) return text;
  const normalizedText = text.normalize('NFC');
  const lower = normalizedText.toLowerCase();
  const parts: ReactNode[] = [];
  let cursor = 0;
  let matchIdx = lower.indexOf(normalizedQuery, cursor);

  while (matchIdx !== -1) {
    if (matchIdx > cursor) {
      parts.push(normalizedText.slice(cursor, matchIdx));
    }
    const end = matchIdx + normalizedQuery.length;
    parts.push(
      <mark
        key={`m-${matchIdx}`}
        className="bg-amber-200 dark:bg-amber-700/70 text-slate-900 dark:text-slate-100 rounded px-0.5"
      >
        {normalizedText.slice(matchIdx, end)}
      </mark>
    );
    cursor = end;
    matchIdx = lower.indexOf(normalizedQuery, cursor);
  }

  if (parts.length === 0) return text;
  if (cursor < normalizedText.length) {
    parts.push(normalizedText.slice(cursor));
  }
  return parts;
}

function renderMathElement(
  latex: string,
  valid: boolean,
  displayMode: boolean,
  locale: ManualLocale,
  key: string
): ReactNode {
  const msgs = MANUAL_MESSAGES[locale];
  if (valid) {
    const rendered = renderSafeLatexHtml(latex, displayMode);
    if (rendered.ok) {
      if (displayMode) {
        return (
          <div
            key={key}
            data-testid="manual-math-block"
            className="my-2 overflow-x-auto py-1 text-center"
            dangerouslySetInnerHTML={{ __html: rendered.html }}
          />
        );
      }
      return (
        <span
          key={key}
          data-testid="manual-math-inline"
          className="inline-block align-baseline"
          dangerouslySetInnerHTML={{ __html: rendered.html }}
        />
      );
    }
  }

  return (
    <code
      key={key}
      data-testid="manual-math-fallback"
      title={msgs.invalidMathLabel}
      className="px-1.5 py-0.5 rounded bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 font-mono-math text-[11px]"
    >
      {latex}
    </code>
  );
}

function renderInlines(
  nodes: ManualInline[],
  locale: ManualLocale,
  normalizedQuery: string,
  onNavigateSection: (sectionId: string) => void,
  onSwitchManualLocale: (locale: ManualLocale) => void
): ReactNode {
  const msgs = MANUAL_MESSAGES[locale];
  return nodes.map((node, idx) => {
    const key = `in-${idx}`;
    switch (node.type) {
      case 'text':
        return <Fragment key={key}>{renderHighlightedText(node.value, normalizedQuery)}</Fragment>;
      case 'strong':
        return (
          <strong key={key} className="font-semibold text-slate-900 dark:text-slate-100">
            {renderInlines(node.children, locale, normalizedQuery, onNavigateSection, onSwitchManualLocale)}
          </strong>
        );
      case 'em':
        return (
          <em key={key} className="italic">
            {renderInlines(node.children, locale, normalizedQuery, onNavigateSection, onSwitchManualLocale)}
          </em>
        );
      case 'code':
        return (
          <code
            key={key}
            className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-indigo-700 dark:text-indigo-300 font-mono-math text-[11.5px] break-words"
          >
            {renderHighlightedText(node.value, normalizedQuery)}
          </code>
        );
      case 'math_inline':
        return renderMathElement(node.latex, node.valid, false, locale, key);
      case 'link': {
        const label = renderInlines(
          node.label,
          locale,
          normalizedQuery,
          onNavigateSection,
          onSwitchManualLocale
        );
        if (node.href.kind === 'section') {
          const targetId = node.href.sectionId;
          return (
            <button
              key={key}
              type="button"
              onClick={() => onNavigateSection(targetId)}
              className="text-indigo-600 dark:text-indigo-400 underline hover:opacity-80 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded"
            >
              {label}
            </button>
          );
        }
        if (node.href.kind === 'switch_locale') {
          const targetLocale = node.href.locale;
          return (
            <button
              key={key}
              type="button"
              onClick={() => onSwitchManualLocale(targetLocale)}
              className="text-indigo-600 dark:text-indigo-400 underline hover:opacity-80 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded"
            >
              {label}
            </button>
          );
        }
        if (node.href.kind === 'external') {
          return (
            <a
              key={key}
              href={node.href.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-0.5 text-indigo-600 dark:text-indigo-400 underline hover:opacity-80 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded"
            >
              <span>{label}</span>
              <ExternalLink className="w-3 h-3 inline shrink-0" aria-hidden="true" />
            </a>
          );
        }
        return (
          <span
            key={key}
            data-testid="manual-unsafe-link-blocked"
            title={msgs.unsafeLinkBlocked}
            className="text-slate-500 dark:text-slate-400 line-through"
          >
            {label}
          </span>
        );
      }
    }
  });
}

function renderList(
  list: ManualListBlock,
  locale: ManualLocale,
  normalizedQuery: string,
  onNavigateSection: (sectionId: string) => void,
  onSwitchManualLocale: (locale: ManualLocale) => void,
  key: string,
  depth = 0
): ReactNode {
  const Tag = list.ordered ? 'ol' : 'ul';
  const listStyle = list.ordered ? 'list-decimal' : depth === 0 ? 'list-disc' : 'list-[circle]';

  return (
    <Tag key={key} className={`${listStyle} pl-5 space-y-1.5`}>
      {list.items.map((item, idx) => (
        <li key={`${key}-li-${idx}`} className="leading-relaxed">
          <div>
            {renderInlines(item.content, locale, normalizedQuery, onNavigateSection, onSwitchManualLocale)}
          </div>
          {item.nestedLists.length > 0 && (
            <div className="mt-1">
              {item.nestedLists.map((nested, nIdx) =>
                renderList(
                  nested,
                  locale,
                  normalizedQuery,
                  onNavigateSection,
                  onSwitchManualLocale,
                  `${key}-li-${idx}-n-${nIdx}`,
                  depth + 1
                )
              )}
            </div>
          )}
        </li>
      ))}
    </Tag>
  );
}

export function ManualRenderer({
  blocks,
  locale,
  highlightQuery = '',
  onNavigateSection,
  onSwitchManualLocale,
}: ManualRendererProps) {
  const normalizedQuery = normalizeSearchQuery(highlightQuery);

  return (
    <div className="space-y-3 text-xs sm:text-[13px] text-slate-700 dark:text-slate-200 leading-relaxed break-words">
      {blocks.map((block, idx) => {
        const key = `blk-${idx}`;
        switch (block.type) {
          case 'heading': {
            const content = renderInlines(
              block.children,
              locale,
              normalizedQuery,
              onNavigateSection,
              onSwitchManualLocale
            );
            if (block.level === 3) {
              return (
                <h3 key={key} className="text-sm font-bold text-slate-900 dark:text-slate-100 pt-2">
                  {content}
                </h3>
              );
            }
            return (
              <h4 key={key} className="text-xs font-bold text-slate-800 dark:text-slate-200 pt-1">
                {content}
              </h4>
            );
          }
          case 'paragraph':
            return (
              <p key={key}>
                {renderInlines(
                  block.children,
                  locale,
                  normalizedQuery,
                  onNavigateSection,
                  onSwitchManualLocale
                )}
              </p>
            );
          case 'blockquote':
            return (
              <blockquote
                key={key}
                className="border-l-3 border-indigo-400 dark:border-indigo-500 pl-3 py-1 bg-indigo-50/60 dark:bg-indigo-950/30 rounded-r-lg text-slate-700 dark:text-slate-300"
              >
                {renderInlines(
                  block.children,
                  locale,
                  normalizedQuery,
                  onNavigateSection,
                  onSwitchManualLocale
                )}
              </blockquote>
            );
          case 'list':
            return renderList(
              block,
              locale,
              normalizedQuery,
              onNavigateSection,
              onSwitchManualLocale,
              key
            );
          case 'code_block':
            return (
              <div key={key} className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                <pre className="p-3 bg-slate-50 dark:bg-slate-950/70 font-mono-math text-[11.5px] text-slate-800 dark:text-slate-200 leading-snug">
                  <code>{block.code}</code>
                </pre>
              </div>
            );
          case 'table':
            return (
              <div key={key} className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-100 dark:bg-slate-800/80">
                    <tr>
                      {block.headers.map((cell, cIdx) => (
                        <th
                          key={`${key}-th-${cIdx}`}
                          className="px-2.5 py-1.5 font-semibold text-slate-900 dark:text-slate-100 border-b border-slate-200 dark:border-slate-700"
                        >
                          {renderInlines(
                            cell,
                            locale,
                            normalizedQuery,
                            onNavigateSection,
                            onSwitchManualLocale
                          )}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {block.rows.map((row, rIdx) => (
                      <tr
                        key={`${key}-tr-${rIdx}`}
                        className="border-b last:border-b-0 border-slate-200 dark:border-slate-800"
                      >
                        {row.map((cell, cIdx) => (
                          <td key={`${key}-td-${rIdx}-${cIdx}`} className="px-2.5 py-1.5 align-top">
                            {renderInlines(
                              cell,
                              locale,
                              normalizedQuery,
                              onNavigateSection,
                              onSwitchManualLocale
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          case 'math_block':
            return renderMathElement(block.latex, block.valid, true, locale, key);
          case 'hr':
            return <hr key={key} className="border-slate-200 dark:border-slate-800 my-3" />;
        }
      })}
    </div>
  );
}
