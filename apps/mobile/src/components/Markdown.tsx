import { Fragment, type ReactNode } from 'react';
import { Text, View } from 'react-native';
import { S, font, useTheme } from './theme';

/**
 * Small Markdown renderer for guides: headings (##), bullet lists (-),
 * numbered lists, **bold** and paragraphs. Kept tiny on purpose — no extra
 * dependency, works the same on Android, iOS and the PWA.
 */
export function Markdown({ source }: { source: string }) {
  const { C, T } = useTheme();
  // Blocks are separated by blank lines; every heading is its own block.
  const blocks: string[] = [];
  for (const raw of source.replace(/\r/g, '').split(/\n{2,}/)) {
    let cur: string[] = [];
    for (const line of raw.split('\n')) {
      if (/^#{1,3}\s/.test(line)) {
        if (cur.length) blocks.push(cur.join('\n'));
        blocks.push(line);
        cur = [];
      } else if (line.trim()) cur.push(line);
    }
    if (cur.length) blocks.push(cur.join('\n'));
  }
  return <View style={{ gap: S.md }}>{blocks.map((block, i) => renderBlock(block, i, { C, T }))}</View>;
}

function renderBlock(block: string, i: number, { C, T }: Pick<ReturnType<typeof useTheme>, 'C' | 'T'>): ReactNode {
  const lines = block.split('\n');
  if (/^#{1,3}\s/.test(lines[0])) {
    const level = lines[0].match(/^#+/)![0].length;
    return (
      <Fragment key={i}>
        <Text style={[level === 1 ? T.title : T.heading, { marginTop: S.sm }]} accessibilityRole="header">
          {inline(lines[0].replace(/^#+\s/, ''))}
        </Text>
        {lines.length > 1 && renderBlock(lines.slice(1).join('\n'), i + 0.5, { C, T })}
      </Fragment>
    );
  }
  if (lines.every((l) => /^\s*([-*]|\d+\.)\s/.test(l))) {
    return (
      <View key={i} style={{ gap: S.sm }}>
        {lines.map((l, j) => {
          const numbered = l.match(/^\s*(\d+)\.\s/);
          return (
            <View key={j} style={{ flexDirection: 'row', gap: S.sm }}>
              <Text style={[T.reading, { color: C.leaf, ...font('700'), minWidth: 18 }]}>
                {numbered ? `${numbered[1]}.` : '•'}
              </Text>
              <Text style={[T.reading, { flex: 1 }]}>{inline(l.replace(/^\s*([-*]|\d+\.)\s/, ''))}</Text>
            </View>
          );
        })}
      </View>
    );
  }
  return (
    <Text key={i} style={T.reading}>
      {inline(lines.join(' '))}
    </Text>
  );
}

function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith('**') && part.endsWith('**') ? (
      <Text key={i} style={font('700', 'serif')}>
        {part.slice(2, -2)}
      </Text>
    ) : (
      part
    ),
  );
}
