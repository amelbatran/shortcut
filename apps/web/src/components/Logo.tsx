import { wordmark } from '@shortcut/core';

/** The SHORTCUT wordmark from the brand book, drawn in the current text colour. */
export function Wordmark({ height = 20, copyright = true, title }: { height?: number; copyright?: boolean; title?: string }) {
  const width = (height * wordmark.width) / wordmark.height;
  return (
    <svg
      className="wordmark"
      viewBox={wordmark.viewBox}
      width={width}
      height={height}
      fill="currentColor"
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      {wordmark.paths.map((d, i) => <path key={i} d={d} />)}
      {copyright ? <path d={wordmark.copyright} /> : null}
    </svg>
  );
}

export function Logo({ small }: { small?: string }) {
  return (
    <span className="logo">
      <Wordmark height={20} title="Shortcut" />
      {small ? <small>{small}</small> : null}
    </span>
  );
}
