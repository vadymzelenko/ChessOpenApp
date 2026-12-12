import {
  boardThemes,
  ChevronRight,
  type AppIcon,
  type BoardThemeId,
  palettes,
  PieceIcon,
  type PieceKind,
  type PieceSetId,
  pieceSets,
  PressableScale,
  ThemedText,
  type ThemeName,
  useTheme,
} from '@chess-open/ui';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

/** Language names in their own language (not translated). */
export const LANGUAGE_NAMES = {
  ru: 'Русский',
  uk: 'Українська',
  pl: 'Polski',
  en: 'English',
} as const;

/** A card that holds menu rows separated by hairlines. */
export function MenuGroup({ children }: { children: ReactNode }) {
  const theme = useTheme();
  return (
    <View
      style={{
        borderRadius: theme.radii.xl,
        borderWidth: 1,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.surface,
        overflow: 'hidden',
      }}>
      {children}
    </View>
  );
}

/** One menu entry: icon, title, current value and a chevron. */
export function MenuRow({
  icon: Icon,
  title,
  value,
  onPress,
  first = false,
}: {
  icon: AppIcon;
  title: string;
  value?: string;
  onPress: () => void;
  first?: boolean;
}) {
  const theme = useTheme();
  const c = theme.colors;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={value ? `${title}: ${value}` : title}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.md,
        minHeight: 56,
        paddingHorizontal: theme.spacing.lg,
        paddingVertical: theme.spacing.sm,
        borderTopWidth: first ? 0 : 1,
        borderTopColor: c.border,
        backgroundColor: pressed ? c.surfaceRaised : 'transparent',
      })}>
      <View
        style={{
          width: 32,
          height: 32,
          borderRadius: theme.radii.md,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: c.surfaceRaised,
        }}>
        <Icon color={c.text} size={18} />
      </View>
      <ThemedText style={{ flex: 1, minWidth: 0 }} numberOfLines={1}>
        {title}
      </ThemedText>
      {value ? (
        <ThemedText
          variant="caption"
          tone="textMuted"
          numberOfLines={1}
          style={{ flexShrink: 1, maxWidth: '45%', textAlign: 'right' }}>
          {value}
        </ThemedText>
      ) : null}
      <ChevronRight color={c.textMuted} size={18} />
    </Pressable>
  );
}

/** Radio card with a selection ring. */
function Choice({
  selected,
  label,
  onPress,
  children,
  width,
}: {
  selected: boolean;
  label: string;
  onPress: () => void;
  children: ReactNode;
  width?: number;
}) {
  const theme = useTheme();
  return (
    <View style={{ width }}>
      <PressableScale
        accessibilityRole="radio"
        accessibilityLabel={label}
        accessibilityState={{ selected }}
        onPress={onPress}
        style={{
          padding: 4,
          gap: 4,
          borderRadius: theme.radii.lg,
          borderWidth: 2,
          borderColor: selected ? theme.colors.accent : 'transparent',
          alignItems: 'center',
        }}>
        {children}
        <ThemedText
          variant="caption"
          tone={selected ? 'text' : 'textMuted'}
          numberOfLines={1}
          style={{ fontFamily: selected ? theme.typography.family.semibold : undefined }}>
          {label}
        </ThemedText>
      </PressableScale>
    </View>
  );
}

/** Mini screenshot of an app theme. */
export function ThemeSwatch({
  name,
  label,
  selected,
  onPress,
  width,
}: {
  name: ThemeName;
  label: string;
  selected: boolean;
  onPress: () => void;
  width: number;
}) {
  const theme = useTheme();
  const p = palettes[name];
  const inner = width - 12;
  return (
    <Choice selected={selected} label={label} onPress={onPress} width={width}>
      <View
        style={{
          width: inner,
          height: Math.round(inner * 0.72),
          borderRadius: theme.radii.md,
          backgroundColor: p.background,
          borderWidth: 1,
          borderColor: p.border,
          padding: 8,
          gap: 6,
          overflow: 'hidden',
        }}>
        <View style={{ height: 6, width: '55%', borderRadius: 3, backgroundColor: p.text }} />
        <View
          style={{
            flex: 1,
            borderRadius: 6,
            backgroundColor: p.surface,
            borderWidth: 1,
            borderColor: p.border,
            padding: 6,
            gap: 4,
          }}>
          <View
            style={{ height: 4, width: '70%', borderRadius: 2, backgroundColor: p.textMuted }}
          />
          <View
            style={{ height: 4, width: '45%', borderRadius: 2, backgroundColor: p.textMuted }}
          />
        </View>
        <View style={{ height: 10, borderRadius: 5, backgroundColor: p.accent }} />
      </View>
    </Choice>
  );
}

/** Two-by-two board corner. */
export function BoardSwatch({
  id,
  label,
  selected,
  onPress,
  width,
}: {
  id: BoardThemeId;
  label: string;
  selected: boolean;
  onPress: () => void;
  width: number;
}) {
  const theme = useTheme();
  const b = boardThemes[id];
  const cell = Math.floor((width - 12) / 2);
  return (
    <Choice selected={selected} label={label} onPress={onPress} width={width}>
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          width: cell * 2,
          borderRadius: theme.radii.sm,
          overflow: 'hidden',
        }}>
        {[b.light, b.dark, b.dark, b.light].map((c, i) => (
          <View key={i} style={{ width: cell, height: cell, backgroundColor: c }} />
        ))}
      </View>
    </Choice>
  );
}

/** A knight and a queen of the set on the chosen board. */
export function PieceSetSwatch({
  id,
  boardTheme,
  selected,
  onPress,
  width,
}: {
  id: PieceSetId;
  boardTheme: BoardThemeId;
  selected: boolean;
  onPress: () => void;
  width: number;
}) {
  const theme = useTheme();
  const b = boardThemes[boardTheme];
  const cell = Math.floor((width - 12) / 2);
  return (
    <Choice selected={selected} label={pieceSets[id].name} onPress={onPress} width={width}>
      <View style={{ flexDirection: 'row', borderRadius: theme.radii.sm, overflow: 'hidden' }}>
        <View style={{ width: cell, height: cell, backgroundColor: b.light }}>
          <PieceIcon set={id} color="w" kind="n" size={cell} />
        </View>
        <View style={{ width: cell, height: cell, backgroundColor: b.dark }}>
          <PieceIcon set={id} color="b" kind="q" size={cell} />
        </View>
      </View>
    </Choice>
  );
}

const BACK_RANK: PieceKind[] = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];

/** Two ranks of the start position: preview of the board + pieces. */
export function BoardPreview({
  boardTheme,
  pieceSet,
  width,
}: {
  boardTheme: BoardThemeId;
  pieceSet: PieceSetId;
  width: number;
}) {
  const theme = useTheme();
  const b = boardThemes[boardTheme];
  const cell = Math.floor(width / 8);
  const rank = (color: 'w' | 'b', pawns: boolean, row: number) => (
    <View style={{ flexDirection: 'row' }}>
      {BACK_RANK.map((kind, i) => (
        <View
          key={i}
          style={{ width: cell, height: cell, backgroundColor: (i + row) % 2 ? b.dark : b.light }}>
          <PieceIcon set={pieceSet} color={color} kind={pawns ? 'p' : kind} size={cell} />
        </View>
      ))}
    </View>
  );
  return (
    <View
      style={{
        alignSelf: 'center',
        borderRadius: theme.radii.md,
        overflow: 'hidden',
        width: cell * 8,
      }}>
      {rank('b', false, 0)}
      {rank('b', true, 1)}
      {rank('w', true, 0)}
      {rank('w', false, 1)}
    </View>
  );
}
