export type ColorSide = 'w' | 'b';

export type BoardTheme = 'emerald' | 'walnut' | 'slate' | 'maple';

export type ShapeColor = 'emerald' | 'amber' | 'rose' | 'sky';

export type MoveAnnotation = '!!' | '!' | '!?' | '?!' | '?' | '??' | '';

export interface ArrowShape {
  from: string;
  to: string;
  color: ShapeColor;
}

export interface SquareHighlight {
  square: string;
  color: ShapeColor;
}

export interface SRSData {
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  lapses: number;
  dueAt: number;
  lastReviewedAt: number | null;
  totalAttempts: number;
  correctAttempts: number;
  mastery: number; // 0 to 100
}

export interface MoveNode {
  id: string;
  parentId: string | null;
  san: string;
  uci: string;
  from: string;
  to: string;
  promotion?: 'q' | 'r' | 'b' | 'n';
  fen: string;
  ply: number;
  turn: ColorSide;
  comment: string;
  annotation: MoveAnnotation;
  isMainline: boolean;
  arrows: ArrowShape[];
  highlights: SquareHighlight[];
  children: string[];
  srs: SRSData;
}

export interface Repertoire {
  id: string;
  name: string;
  description: string;
  side: ColorSide;
  color: string;
  folderId: string | null;
  rootFen: string;
  rootComment: string;
  rootChildren: string[];
  nodes: Record<string, MoveNode>;
  createdAt: number;
  updatedAt: number;
}

export interface Folder {
  id: string;
  name: string;
  color: string;
  createdAt: number;
}

export interface DailyStat {
  date: string; // YYYY-MM-DD
  movesReviewed: number;
  correctCount: number;
  incorrectCount: number;
  practiceSeconds: number;
}

export interface AppSettings {
  theme: 'dark' | 'light';
  boardTheme: BoardTheme;
  soundEnabled: boolean;
  showCoordinates: boolean;
  showLegalMoves: boolean;
  playerName: string;
  aiStrength: 1 | 2 | 3;
}

export type AppTab = 'home' | 'repertoires' | 'practice' | 'analytics' | 'profile';

export type ReviewGrade = 'again' | 'hard' | 'good' | 'easy';

export interface OpeningTemplate {
  id: string;
  eco: string;
  name: string;
  side: ColorSide;
  family: string;
  movesPreview: string;
  description: string;
  keyIdeas: string[];
  pgn: string;
}
