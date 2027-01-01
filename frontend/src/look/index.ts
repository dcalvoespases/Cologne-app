// Everything the screens use of the look, from one place: import { Panel, Wall } from '@/look'.

// One bottle
export { Panel } from './Panel'; // name, smells, when, how much is left, worn + button
export { Bottle } from './Bottle'; // 3D portrait, else photo, else drawn
export { Flask, FlaskArt, SmellFlask } from './flask'; // how much is left with its words; the drawing; the drawing full of a smell
export { portraitKey, findPortrait, keepPortrait, dropPortraits } from './portraits'; // for the shelf, which draws them

// Smells
export { SmellBlock, SmellBlocks, SmellStrip } from './smell'; // one, up to three across, small without words
export { Sign, Blotters, Tree, Orb, Drawing } from './Drawing'; // bare pictures
export { signOf, knownSmells, tintOf, shapeOf } from './smells'; // null for unknown words; the bottle's colour and shape
export { SIGNS, TREES, SHAPES, SHAPE_NAMES, type BottleShape, type Shape } from './drawings';

// When
export { Seasons, DayNight } from './when';

// Many
export { Wall, WallCell, WallComing, Row, useWallColumns } from './Wall';

// Choosing and doing
export { Choice, BlockChoice, type BlockOption } from './choices';
export { CologneButton, LookButton } from './buttons';
export { Press, useBarSpace, BarSpace, useMargin, useNarrow } from './press';

// Around
export { Sheet, useCloseSheet } from './Sheet';
export { Note, ErrorNote } from './Note';
export { Landscape, Sun, Moon, Hill, hillTone } from './scenery';

// Words
export { lineOf, smellName, seasonsText, listOf, capital, percent } from './words';
export { ago } from './ago';
