import type { LevelDef } from '../types.ts';
import { MARKET } from './market.ts';
import { ROOFTOP } from './rooftop.ts';
import { YARD } from './yard.ts';
import { HARBOUR } from './harbour.ts';
import { WAREHOUSE } from './warehouse.ts';
import { TOWER } from './tower.ts';

export const LEVELS: LevelDef[] = [YARD, MARKET, HARBOUR, WAREHOUSE, ROOFTOP, TOWER];
