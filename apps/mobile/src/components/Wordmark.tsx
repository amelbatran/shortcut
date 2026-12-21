import Svg, { Path } from 'react-native-svg';
import { wordmark } from '@shortcut/core';
import { colors } from '../theme';

/** The SHORTCUT wordmark from the brand book. */
export function Wordmark({ height = 20, color = colors.brand }: { height?: number; color?: string }) {
  const width = (height * wordmark.width) / wordmark.height;
  return (
    <Svg width={width} height={height} viewBox={wordmark.viewBox} fill={color} accessibilityRole="image" accessibilityLabel="Shortcut">
      {wordmark.paths.map((d, i) => <Path key={i} d={d} />)}
      <Path d={wordmark.copyright} />
    </Svg>
  );
}
