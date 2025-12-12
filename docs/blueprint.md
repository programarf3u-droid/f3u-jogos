# **App Name**: Jogo da Velha Realtime

## Core Features:

- New Game Creation: Generate a unique game ID and initialize a new game in Firestore.
- Join Existing Game: Allow a second player to join an existing game using its game ID.
- Realtime Board Updates: Use Firestore's `onSnapshot` to listen for board changes and update the UI in realtime.
- Turn Management: Enforce turn-based gameplay, preventing players from making moves out of turn.
- Win Condition Detection: Automatically detect win conditions (three in a row) and declare the winner. Or declare a draw when all squares are filled and no winner
- Game State Persistence: Persist game state (board, current turn) in Firestore to maintain game integrity.
- UI Reset: Offer the option to reset a finished game via a 'Play Again' button that reinitializes the game in Firestore

## Style Guidelines:

- Primary color: Deep Indigo (#4527A0) to provide a sense of focus.
- Background color: Very light lavender (#F3E5F5). Provides good visual contrast without distracting from the board.
- Accent color: Amber (#FFB300) to highlight active elements and game status messages, such as the current player's turn or game result.
- Body and headline font: 'Inter', sans-serif, for clean and modern readability.
- Use simple, recognizable icons for X and O markers.
- Center the Tic-Tac-Toe board on the screen for better focus.
- Use subtle animations when a player makes a move or when the game ends.