'use client';

import { useEffect, useState, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { doc, onSnapshot, updateDoc, getDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Home, Loader2, Circle, X, Copy, RefreshCw, Users } from 'lucide-react';
import { calculateWinner, BoardState, Player } from '@/lib/game-logic';
import { useToast } from "@/hooks/use-toast";
import Link from 'next/link';

type Game = {
  board: BoardState;
  currentPlayer: Player;
  players: { X: string | null; O: string | null; };
  winner: Player | null;
  isDraw: boolean;
  startedBy: Player;
};

const PlayerIcon = ({ player, className }: { player: Player, className?: string }) => {
  const iconClasses = "w-full h-full";
  if (player === 'X') {
    return <X className={`${iconClasses} text-primary ${className}`} strokeWidth={3} />;
  }
  if (player === 'O') {
    return <Circle className={`${iconClasses} text-accent ${className}`} strokeWidth={3} />;
  }
  return null;
};

export default function GamePage() {
  const params = useParams();
  const router = useRouter();
  const { toast } = useToast();
  const gameId = params.gameId as string;

  const [game, setGame] = useState<Game | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [playerId, setPlayerId] = useState<string | null>(null);

  useEffect(() => {
    let storedPlayerId = localStorage.getItem('playerId');
    if (!storedPlayerId) {
      storedPlayerId = `player_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
      localStorage.setItem('playerId', storedPlayerId);
    }
    setPlayerId(storedPlayerId);
  }, []);

  const playerSymbol = useMemo<Player | 'spectator'>(() => {
    if (!game || !playerId) return 'spectator';
    if (game.players.X === playerId) return 'X';
    if (game.players.O === playerId) return 'O';
    return 'spectator';
  }, [game, playerId]);

  useEffect(() => {
    if (!gameId || !playerId) return;

    const gameRef = doc(db, 'games', gameId);

    // First, try to join the game
    const joinGame = async () => {
      try {
        const docSnap = await getDoc(gameRef);
        if (docSnap.exists()) {
          const gameData = docSnap.data() as Game;
          const { X, O } = gameData.players;

          // If I'm not in the game, try to join
          if (X !== playerId && O !== playerId) {
            if (X === null) {
              await updateDoc(gameRef, { 'players.X': playerId });
            } else if (O === null) {
              await updateDoc(gameRef, { 'players.O': playerId });
            }
          }
        } else {
           setError('Jogo não encontrado. Verifique o ID e tente novamente.');
           setLoading(false);
           return;
        }
      } catch (err) {
        console.error("Error joining game:", err);
        setError('Erro ao conectar ao jogo.');
        setLoading(false);
        return;
      }

      // After attempting to join, set up the real-time listener
      const unsubscribe = onSnapshot(gameRef, (docSnap) => {
        if (docSnap.exists()) {
          setGame(docSnap.data() as Game);
          setError(null);
        } else {
          setError('Jogo não encontrado.');
        }
        setLoading(false);
      }, (err) => {
        console.error("Firestore snapshot error:", err);
        setError('Erro ao conectar ao jogo.');
        setLoading(false);
      });
      
      return unsubscribe;
    };

    const unsubscribePromise = joinGame();

    return () => {
      unsubscribePromise.then(unsubscribe => {
        if (unsubscribe) {
          unsubscribe();
        }
      });
    };
  }, [gameId, playerId]);


  const handleCellClick = async (index: number) => {
    if (!game || game.winner || game.isDraw || game.board[index] || playerSymbol !== game.currentPlayer) {
      return;
    }

    const newBoard = [...game.board];
    newBoard[index] = game.currentPlayer;

    const winner = calculateWinner(newBoard);
    const isDraw = !winner && newBoard.every(cell => cell !== null);
    const nextPlayer = game.currentPlayer === 'X' ? 'O' : 'X';

    try {
      await updateDoc(doc(db, 'games', gameId), {
        board: newBoard,
        currentPlayer: nextPlayer,
        winner: winner,
        isDraw: isDraw,
      });
    } catch (e) {
      console.error("Error updating game:", e);
      toast({
        title: "Erro",
        description: "Não foi possível fazer a jogada. Tente novamente.",
        variant: "destructive",
      });
    }
  };

  const handlePlayAgain = async () => {
    if (!game) return;
    const nextStarter = game.startedBy === 'X' ? 'O' : 'X';
    try {
      await updateDoc(doc(db, 'games', gameId), {
        board: Array(9).fill(null),
        currentPlayer: nextStarter,
        winner: null,
        isDraw: false,
        startedBy: nextStarter,
      });
    } catch(e) {
      console.error("Error resetting game:", e);
      toast({
        title: "Erro",
        description: "Não foi possível reiniciar o jogo.",
        variant: "destructive",
      });
    }
  };

  const copyGameId = () => {
    navigator.clipboard.writeText(gameId);
    toast({
      description: "O ID do jogo foi copiado!",
    });
  };

  const getStatusMessage = () => {
    if (!game) return "Carregando...";
    if (game.winner) {
      const winner = game.winner;
      const amIWinner = winner === playerSymbol;
      return `Vencedor: ${winner}${amIWinner ? ' (Você)' : ''}!`;
    }
    if (game.isDraw) return "Empate!";
    const isMyTurn = playerSymbol === game.currentPlayer;
    return `Vez de: ${game.currentPlayer}${isMyTurn ? ' (Você)' : ''}`;
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="h-12 w-12 animate-spin text-primary" />
        <p className="ml-4 text-lg font-semibold">Conectando ao jogo...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4">
        <Card className="max-w-md text-center p-6">
            <h2 className="text-2xl font-bold text-destructive mb-2">Erro</h2>
            <p className="text-destructive-foreground mb-4">{error}</p>
            <Link href="/">
              <Button variant="outline">
                <Home className="mr-2 h-4 w-4" />
                Voltar para o início
              </Button>
            </Link>
        </Card>
      </div>
    );
  }

  if (!game) return null;

  const isGameOver = game.winner || game.isDraw;
  const waitingForOpponent = !game.players.X || !game.players.O;

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-background p-4 space-y-4 md:space-y-6">
      <div className="absolute top-4 right-4 flex items-center gap-2">
        {playerSymbol && playerSymbol !== 'spectator' && (
          <div className="flex items-center gap-2 text-muted-foreground bg-card px-3 py-1.5 rounded-full text-sm">
              Você: <PlayerIcon player={playerSymbol} className="w-5 h-5"/>
          </div>
        )}
        <Link href="/" aria-label="Voltar para o início">
            <Button variant="outline" size="icon">
                <Home className="h-5 w-5" />
            </Button>
        </Link>
      </div>

      <Card className="w-full max-w-sm sm:max-w-md relative shadow-2xl animate-in fade-in-50 zoom-in-95 duration-500">
        <CardHeader className="text-center pt-8">
          <CardTitle className="text-2xl font-headline">Jogo da Velha</CardTitle>
          <div className="flex justify-center items-center gap-2 text-sm text-muted-foreground">
            <span>ID: {gameId.substring(0, 8)}...</span>
            <Button variant="ghost" size="icon" className="h-6 w-6" onClick={copyGameId} aria-label="Copiar ID do Jogo">
              <Copy className="h-4 w-4" />
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {waitingForOpponent && !isGameOver && (
             <div className="aspect-square flex flex-col items-center justify-center bg-secondary rounded-lg p-4">
                <Users className="h-10 w-10 text-muted-foreground animate-pulse"/>
                <p className="mt-4 text-center text-muted-foreground font-semibold">Aguardando oponente...</p>
             </div>
          )}
          {!waitingForOpponent || isGameOver ? (
            <div className="grid grid-cols-3 gap-2 aspect-square">
              {game.board.map((cell, index) => (
                <button
                  key={index}
                  onClick={() => handleCellClick(index)}
                  disabled={isGameOver || cell !== null || playerSymbol !== game.currentPlayer || waitingForOpponent}
                  className="flex items-center justify-center rounded-lg bg-secondary aspect-square p-2 sm:p-4
                            hover:bg-primary/10 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2
                            disabled:cursor-not-allowed disabled:opacity-70 transition-all duration-200"
                  aria-label={`Posição ${index + 1}: ${cell || 'Vazio'}`}
                >
                  {cell && <div className="w-full h-full animate-in zoom-in-75"><PlayerIcon player={cell} /></div>}
                </button>
              ))}
            </div>
          ): null}
        </CardContent>
      </Card>
      
      <div className="w-full max-w-sm sm:max-w-md">
        <Alert className={`border-accent bg-accent/10 font-bold text-lg text-center ${isGameOver ? 'animate-in fade-in-0 zoom-in-95' : ''}`}>
          <AlertDescription className="flex items-center justify-center gap-2 text-accent-foreground">
            {game.winner && <PlayerIcon player={game.winner} className="w-6 h-6" />}
            <span>{getStatusMessage()}</span>
          </AlertDescription>
        </Alert>
      </div>

      {isGameOver && playerSymbol !== 'spectator' && (
        <Button onClick={handlePlayAgain} size="lg" className="font-bold animate-in fade-in-0 zoom-in-95">
            <RefreshCw className="mr-2 h-4 w-4" />
            Jogar Novamente
        </Button>
      )}

    </main>
  );
}
