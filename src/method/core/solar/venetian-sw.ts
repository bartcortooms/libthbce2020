import type { SwDirectional } from './sw-model.js';

export interface VenetianMatrices {
  kind?: 'e' | 'c';
  grid: {
    sunHeights: number[]; // degrees, ascending
    bladeTilts: number[]; // degrees, ascending
  };
  // data[i][j] corresponds to sunHeights[i], bladeTilts[j]
  data: SwDirectional[][];
}
