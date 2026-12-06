// Beginner lessons: one idea each, with a small task on the board. Black pieces stand still as targets.
export const LESSONS = [
  { id: 'pawn', title: 'The Pawn', text: 'Pawns march forward one square, or two on their first move. They capture one square diagonally forward. Take the enemy pawn.', fen: 'k7/8/8/8/2p5/8/3P4/K7 w - - 0 1', goal: 'capture' },
  { id: 'rook', title: 'The Rook', text: 'The rook moves any distance in straight lines along ranks and files. Capture both targets.', fen: 'k7/8/1p6/8/8/6p1/8/K2R4 w - - 0 1', goal: 'capture' },
  { id: 'bishop', title: 'The Bishop', text: 'The bishop moves any distance diagonally, and always stays on its colour. Capture both targets.', fen: 'k7/8/8/6p1/8/4p3/8/K1B5 w - - 0 1', goal: 'capture' },
  { id: 'knight', title: 'The Knight', text: 'The knight jumps in an L shape: two squares one way, then one to the side. It can leap over pieces. Capture all three targets.', fen: 'k7/8/5p2/8/4p3/2p5/8/KN6 w - - 0 1', goal: 'capture' },
  { id: 'queen', title: 'The Queen', text: 'The queen moves like a rook and a bishop together. She is your strongest piece. Capture all the targets.', fen: '7k/8/8/7p/p7/8/5p2/K2Q4 w - - 0 1', goal: 'capture' },
  { id: 'king', title: 'The King', text: 'The king moves one square in any direction. If he is attacked (check) you must save him. Capture the two pawns.', fen: 'k7/8/8/8/5p2/3p4/8/4K3 w - - 0 1', goal: 'capture' },
  { id: 'castle', title: 'Castling', text: 'Once per game the king can castle: he moves two squares toward a rook and the rook jumps over him. Neither piece may have moved. Tap the king, then the square two to his right.', fen: 'k7/8/8/8/8/8/8/4K2R w K - 0 1', goal: 'move', target: 'e1g1' },
  { id: 'promote', title: 'Promotion', text: 'A pawn that reaches the far side becomes a queen, rook, bishop or knight. Promote your pawn.', fen: 'k7/4P3/8/8/8/8/8/K7 w - - 0 1', goal: 'promote' },
  { id: 'mate', title: 'Checkmate', text: 'Checkmate wins the game: the king is attacked and has no escape. Your king guards the escape squares. Deliver checkmate with the rook.', fen: 'k7/8/1K6/8/8/8/8/7R w - - 0 1', goal: 'mate' },
];
