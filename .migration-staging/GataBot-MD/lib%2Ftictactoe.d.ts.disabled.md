# Migration blocked: TicTacToe declaration only

Source: `lib/tictactoe.d.ts`

This file contains only a TypeScript class declaration; it provides no executable implementation or behavioral contract. In particular, it does not define what the numeric `board` getter represents, how `turn` validates its player/index/coordinates, or how turns and game completion are determined. A runnable CommonJS implementation would require inventing behavior, so none was staged. No command aliases or dependencies are declared by this source.