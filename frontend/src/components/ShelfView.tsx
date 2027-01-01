import { useEffect } from 'react';
import { BottleWall, type ShelfViewProps } from './BottleWall';

/** In the phone apps: a wall of your bottles. The website, which is what the owner uses, has the 3D shelf (ShelfView.web.tsx). */
export function ShelfView({ entries, top, shown, onTone }: ShelfViewProps) {
  useEffect(() => { onTone('light'); }, [onTone]);
  return shown ? <BottleWall entries={entries} top={top} /> : null;
}
