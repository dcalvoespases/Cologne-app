import type { ReactNode } from 'react';
import { ScrollView } from 'react-native';
import { WHITE } from '@/lib/colour';
import type { Entry } from '@/lib/store';
import { Wall, useBarSpace } from '@/look';
import { pageScroll } from './ui';

export interface ShelfViewProps {
  /** The owner's bottles in the order they stand (`inOrder`). */
  entries: Entry[];
  /** Whether it is the part of the screen being looked at. */
  shown: boolean;
  /** How many px the page's words cover at the top. */
  top: number;
  /** The bottle that is out, and its facts. */
  openId: string | null; onOpen: (id: string | null) => void; panel: ReactNode;
  /** What is behind the page's words, so they can be light or dark. */
  onTone: (is: 'light' | 'dark') => void;
}

/** The owner's bottles without 3D: each opens its page, which has the same facts. `children` come above. */
export function BottleWall({ entries, top, children }: Pick<ShelfViewProps, 'entries' | 'top'> & { children?: ReactNode }) {
  const bar = useBarSpace();
  return (
    <ScrollView {...pageScroll} style={{ flex: 1, backgroundColor: WHITE }} contentContainerStyle={{ paddingTop: top, paddingBottom: bar }}>
      {children}
      <Wall items={entries.map((e) => e.snapshot)} line={(item) => item.brand} />
    </ScrollView>
  );
}
