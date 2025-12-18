'use client';

import { useEffect, useState, useMemo, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { doc, onSnapshot, updateDoc, runTransaction, collection, addDoc, serverTimestamp, query, orderBy, getDocs } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger, SheetDescription, SheetFooter } from '@/components/ui/sheet';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Home, Loader2, Circle, X, Copy, RefreshCw, Users, Trophy, RotateCcw, ShieldCheck, History as HistoryIcon, Clock } from 'lucide-react';
import { calculateWinner, BoardState, Player } from '@/lib/game-logic';
import { useToast } from "@/hooks/use-toast";
import Link from 'next/link';
import { format } from 'date-fns';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';

type Game = {
  board: BoardState;
  currentPlayer: Player;
  players: { X: string | null; O: string | null; };
  names: { X: string; O: string; };
  scores: { X: number; O: number; };
  winner: Player | null;
  isDraw: boolean;
  startedBy: Player;
  scoreResetRequest?: Player | null;
  matchCount: number;
};

type Round = {
    scores: { X: number; O: number };
    winner: Player | null;
    isDraw: boolean;
};

type HistoryRecord = {
    id: string;
    matchCount: number;
    finalWinnerName: string;
    finalScores: { X: number; O: number; };
    players: { X: string; O: string; };
    rounds: Round[];
    timestamp: { seconds: number; nanoseconds: number; } | null;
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
  const [history, setHistory] = useState<HistoryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [isNameModalOpen, setIsNameModalOpen] = useState(false);
  const [playerName, setPlayerName] = useState('');
  const [currentMatchRounds, setCurrentMatchRounds] = useState<Round[]>([]);
  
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

  const handleNameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!playerName.trim() || playerSymbol === 'spectator' || !game) {
      return;
    }
    try {
      const gameRef = doc(db, 'games', gameId);
      await updateDoc(gameRef, {
        [`names.${playerSymbol}`]: playerName.trim(),
      });
      setIsNameModalOpen(false);
    } catch (err) {
      console.error("Error setting player name:", err);
      toast({
        title: "Erro",
        description: "Não foi possível definir seu nome. Tente novamente.",
        variant: "destructive",
      });
    }
  };

  const joinGame = useCallback(async (gameRef: any, currentPlayerId: string) => {
    try {
      await runTransaction(db, async (transaction) => {
        const docSnap = await transaction.get(gameRef);
        if (!docSnap.exists()) {
          throw new Error("Jogo não encontrado.");
        }

        const gameData = docSnap.data() as Game;
        const { X, O } = gameData.players;
        let playerAssigned: Player | null = null;
        
        if (X === currentPlayerId) playerAssigned = 'X';
        else if (O === currentPlayerId) playerAssigned = 'O';

        if (playerAssigned === null) {
          if (X === null) {
            transaction.update(gameRef, { 'players.X': currentPlayerId });
            playerAssigned = 'X';
          } else if (O === null) {
            transaction.update(gameRef, { 'players.O': currentPlayerId });
            playerAssigned = 'O';
          }
        }
        
        if (playerAssigned && gameData.names[playerAssigned].startsWith('Jogador')) {
            setTimeout(() => setIsNameModalOpen(true), 500);
        }
      });
    } catch (err) {
      console.error("Error joining game transaction:", err);
      throw err;
    }
  }, []);

  const fetchHistory = useCallback(async () => {
        const historyRef = collection(db, 'games', gameId, 'history');
        const q = query(historyRef, orderBy('timestamp', 'desc'));
        const querySnapshot = await getDocs(q);
        const historyData = querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as HistoryRecord));
        setHistory(historyData);
  }, [gameId]);

  useEffect(() => {
    if (!gameId || !playerId) return;

    const gameRef = doc(db, 'games', gameId);

    const unsubGame = onSnapshot(gameRef, (docSnap) => {
      if (docSnap.exists()) {
        const gameData = docSnap.data() as Game;
        setGame(gameData);
        
        const currentSymbol = gameData.players.X === playerId ? 'X' : gameData.players.O === playerId ? 'O' : null;
        if(currentSymbol && gameData.names[currentSymbol].startsWith('Jogador')) {
            if(!isNameModalOpen) setIsNameModalOpen(true);
        }

        if (gameData.scoreResetRequest && gameData.scoreResetRequest !== playerSymbol) {
             toast({
                title: 'Pedido de Reset!',
                description: `${gameData.names[gameData.scoreResetRequest as Player]} quer zerar o placar.`,
            });
        }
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
    
    joinGame(gameRef, playerId).catch(err => {
      setError(err.message || 'Erro ao conectar ao jogo.');
      setLoading(false);
    });

    fetchHistory();

    return () => {
      unsubGame();
    };
  }, [gameId, playerId, joinGame, isNameModalOpen, playerSymbol, toast, fetchHistory]);

  const handleCellClick = async (index: number) => {
    if (!game || game.winner || game.isDraw || game.board[index] !== null || playerSymbol !== game.currentPlayer) {
      return;
    }

    const gameRef = doc(db, 'games', gameId);
    
    try {
        await runTransaction(db, async (transaction) => {
            const gameDoc = await transaction.get(gameRef);
            if (!gameDoc.exists()) throw new Error("Document does not exist!");

            const currentGame = gameDoc.data() as Game;
            if (currentGame.board[index] !== null || currentGame.winner) return;

            const newBoard = [...currentGame.board];
            newBoard[index] = currentGame.currentPlayer;

            const winner = calculateWinner(newBoard);
            const isDraw = !winner && newBoard.every(cell => cell !== null);
            const nextPlayer = currentGame.currentPlayer === 'X' ? 'O' : 'X';
            
            const updates: Partial<Game> = {
                board: newBoard,
                currentPlayer: nextPlayer,
                winner: winner,
                isDraw: isDraw,
            };

            if (winner) {
                updates.scores = {
                    ...currentGame.scores,
                    [winner]: currentGame.scores[winner] + 1
                };
            }

            transaction.update(gameRef, updates);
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
  
  const addHistoryRecord = async (gameData: Game, roundsData: Round[]) => {
    if (roundsData.length === 0) return;
    
    const historyRef = collection(db, 'games', gameId, 'history');
    
    const finalScores = gameData.scores;
    let finalWinnerName = 'Empate';
    if (finalScores.X > finalScores.O) {
        finalWinnerName = gameData.names.X;
    } else if (finalScores.O > finalScores.X) {
        finalWinnerName = gameData.names.O;
    }

    try {
        await addDoc(historyRef, {
            matchCount: gameData.matchCount,
            finalWinnerName: finalWinnerName,
            finalScores: finalScores,
            players: gameData.names,
            rounds: roundsData,
            timestamp: serverTimestamp()
        });
        fetchHistory();
    } catch (e) {
      console.error("Error adding to history:", e);
    }
  };

  const handlePlayAgain = async () => {
    if (!game || playerSymbol === 'spectator') return;

    const roundResult: Round = {
      scores: game.scores,
      winner: game.winner,
      isDraw: game.isDraw,
    };
    
    const allRounds = [...currentMatchRounds, roundResult];
    setCurrentMatchRounds(allRounds);

    const gameRef = doc(db, 'games', gameId);
    const nextStarter = game.startedBy === 'X' ? 'O' : 'X';
    try {
      await updateDoc(gameRef, {
        board: Array(9).fill(null),
        currentPlayer: nextStarter,
        winner: null,
        isDraw: false,
        startedBy: nextStarter,
        scoreResetRequest: null,
      });
    } catch (e) {
      console.error("Error starting a new round:", e);
      toast({ title: "Erro", description: "Não foi possível iniciar uma nova rodada.", variant: "destructive" });
    }
  };


  const handleRequestScoreReset = async () => {
    if (!game || playerSymbol === 'spectator') return;

    try {
      await updateDoc(doc(db, 'games', gameId), {
        scoreResetRequest: playerSymbol,
      });
      toast({ description: "Pedido para zerar o placar enviado." });
    } catch (e) {
      console.error("Error requesting score reset:", e);
      toast({ title: "Erro", description: "Não foi possível enviar o pedido.", variant: "destructive" });
    }
  };

  const handleCancelScoreReset = async () => {
    try {
      await updateDoc(doc(db, 'games', gameId), {
        scoreResetRequest: null,
      });
      toast({ description: "Pedido cancelado." });
    } catch (e) {
      console.error("Error cancelling score reset:", e);
      toast({ title: "Erro", description: "Não foi possível cancelar o pedido.", variant: "destructive" });
    }
  };

  const handleRespondToResetRequest = async (accept: boolean) => {
    if (!game || !game.scoreResetRequest) return;
    
    if (accept) {
       const finalRoundResult: Round = {
            scores: game.scores,
            winner: game.winner,
            isDraw: game.isDraw,
        };
       const allRounds = [...currentMatchRounds, finalRoundResult];
       await addHistoryRecord(game, allRounds);
       setCurrentMatchRounds([]);
    }
    
    const gameRef = doc(db, 'games', gameId);
    if (accept) {
      const nextStarter = game.startedBy === 'X' ? 'O' : 'X';
      try {
        await updateDoc(gameRef, {
          scores: { X: 0, O: 0 },
          board: Array(9).fill(null),
          currentPlayer: nextStarter,
          winner: null,
          isDraw: false,
          startedBy: nextStarter,
          scoreResetRequest: null,
          matchCount: (game.matchCount || 1) + 1,
        });
        toast({ description: "Placar zerado! Uma nova partida vai começar." });
      } catch (e) {
        console.error("Error resetting score:", e);
        toast({ title: "Erro", description: "Não foi possível zerar o placar.", variant: "destructive" });
      }
    } else {
      await handleCancelScoreReset();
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
      const winnerName = game.names[game.winner];
      const amIWinner = game.winner === playerSymbol;
      return `Vencedor: ${winnerName}${amIWinner ? ' (Você)' : ''}!`;
    }
    if (game.isDraw) return "Empate!";
    const isMyTurn = playerSymbol === game.currentPlayer;
    return `Vez de: ${game.names[game.currentPlayer]}${isMyTurn ? ' (Você)' : ''}`;
  };
  
  const renderResetScoreSection = () => {
    if (!game || playerSymbol === 'spectator') return null;

    const request = game.scoreResetRequest;
    const opponentSymbol = playerSymbol === 'X' ? 'O' : 'X';
    const opponentName = game.names[opponentSymbol];
    
    if (request === playerSymbol) {
      return (
        <div className="flex items-center justify-center gap-4 mt-4 animate-in fade-in-0">
          <p className="text-muted-foreground">Aguardando {opponentName}...</p>
          <Button variant="outline" size="sm" onClick={handleCancelScoreReset}>Cancelar</Button>
        </div>
      );
    }

    if (request && request !== playerSymbol) {
      return (
        <div className="flex flex-col items-center justify-center gap-2 mt-4 p-4 bg-secondary rounded-lg animate-in fade-in-0">
          <p className="font-semibold text-center">{game.names[request as Player]} quer zerar o placar!</p>
          <div className="flex gap-4">
            <Button size="sm" onClick={() => handleRespondToResetRequest(true)}>Aceitar</Button>
            <Button variant="destructive" size="sm" onClick={() => handleRespondToResetRequest(false)}>Recusar</Button>
          </div>
        </div>
      );
    }
    
    return (
        <div className="w-full flex justify-center items-center gap-4 mt-4">
            <Button variant="outline" onClick={handleRequestScoreReset}>
                <RefreshCw className="mr-2 h-4 w-4" />
                Zerar Placar
            </Button>
        </div>
    );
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

  const isGameOver = !!game.winner || game.isDraw;
  const waitingForOpponent = !game.players.X || !game.players.O;

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-background p-4 space-y-4 md:space-y-6">
      <Dialog open={isNameModalOpen} onOpenChange={setIsNameModalOpen}>
        <DialogContent className="sm:max-w-[425px]">
          <form onSubmit={handleNameSubmit}>
            <DialogHeader>
              <DialogTitle>Qual é o seu nome?</DialogTitle>
              <DialogDescription>
                Seu nome será exibido para o seu oponente.
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="grid grid-cols-4 items-center gap-4">
                <Label htmlFor="name" className="text-right">
                  Nome
                </Label>
                <Input
                  id="name"
                  value={playerName}
                  onChange={(e) => setPlayerName(e.target.value)}
                  className="col-span-3"
                  maxLength={20}
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="submit">Salvar</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      
      <div className="absolute top-4 left-4 flex items-center gap-2">
         <Sheet>
            <SheetTrigger asChild>
                <Button variant="outline" size="icon" onClick={fetchHistory}>
                    <HistoryIcon className="h-5 w-5" />
                    <span className="sr-only">Ver Histórico</span>
                </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-full sm:max-w-md">
                <SheetHeader>
                    <SheetTitle>Histórico de Partidas</SheetTitle>
                    <SheetDescription>
                        Resultados das partidas anteriores.
                    </SheetDescription>
                </SheetHeader>
                <ScrollArea className="h-[calc(100%-80px)] mt-4">
                    <div className="space-y-4 pr-6">
                    {history.length > 0 ? (
                        history.map((record) => (
                           (record.players && record.finalScores) ? (
                            <Card key={record.id} className="p-4">
                                <div className="flex justify-between items-center text-sm mb-2">
                                    <p className="font-bold">Partida {record.matchCount}</p>
                                    {record.timestamp && (
                                        <p className="text-xs text-muted-foreground flex items-center gap-1">
                                            <Clock className="w-3 h-3"/>
                                            {format(new Date(record.timestamp.seconds * 1000), "dd/MM/yy 'às' HH:mm")}
                                        </p>
                                    )}
                                </div>
                                <p className="text-sm text-muted-foreground mb-2">
                                  {record.players.X} (X) vs {record.players.O} (O)
                                </p>
                                <p className="font-semibold text-base mb-3">
                                    {record.finalWinnerName} venceu - {record.finalScores.X} a {record.finalScores.O}
                                </p>
                                {record.rounds && record.rounds.length > 0 && (
                                    <>
                                        <Separator className="my-2"/>
                                        <div className="space-y-1 text-xs text-muted-foreground">
                                            {record.rounds.slice().reverse().map((round, index) => {
                                                const winnerName = round.winner ? record.players[round.winner] : 'Empate';
                                                return (
                                                    <div key={index} className="flex justify-between items-center">
                                                        <span>{round.isDraw ? 'Rodada empatada' : `${winnerName} venceu a rodada`}</span>
                                                        <span className="font-mono">{round.scores.X} x {round.scores.O}</span>
                                                    </div>
                                                )
                                            })}
                                        </div>
                                    </>
                                )}
                            </Card>
                           ) : null
                        ))
                    ) : (
                        <p className="text-muted-foreground text-center mt-8">Nenhuma partida foi finalizada ainda.</p>
                    )}
                    </div>
                </ScrollArea>
            </SheetContent>
        </Sheet>
      </div>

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
        <CardHeader className="text-center pt-8 space-y-4">
          <CardTitle className="text-2xl font-headline">Jogo da Velha</CardTitle>
          <div className="flex justify-around items-center text-center w-full px-4">
             <div className="flex flex-col items-center gap-2 w-2/5">
                <span className="font-bold text-lg truncate max-w-[100px]">{game.names.X}</span>
                 <div className="w-20 h-20 sm:w-24 sm:h-24 p-2">
                  <PlayerIcon player='X'/>
                </div>
                <div className="flex items-center gap-2 text-xl font-bold text-muted-foreground">
                    <Trophy className="w-5 h-5 text-amber-400"/>
                    <span>{game.scores.X}</span>
                </div>
            </div>
            <div className="font-bold text-2xl text-muted-foreground pt-12">vs</div>
            <div className="flex flex-col items-center gap-2 w-2/5">
                <span className="font-bold text-lg truncate max-w-[100px]">{game.names.O}</span>
                 <div className="w-20 h-20 sm:w-24 sm:h-24 p-2">
                  <PlayerIcon player='O'/>
                </div>
                <div className="flex items-center gap-2 text-xl font-bold text-muted-foreground">
                    <Trophy className="w-5 h-5 text-amber-400"/>
                    <span>{game.scores.O}</span>
                </div>
            </div>
          </div>
          <div className="flex justify-center items-center gap-4 text-sm text-muted-foreground pt-2">
              <div className="flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4" />
                  <span>Partida: {game.matchCount || 1}</span>
              </div>
              <div className="flex items-center gap-1">
                  <span>ID: {gameId.substring(0, 4)}...</span>
                  <Button variant="ghost" size="icon" className="h-6 w-6" onClick={copyGameId} aria-label="Copiar ID do Jogo">
                    <Copy className="h-4 w-4" />
                  </Button>
              </div>
          </div>
        </CardHeader>
        <CardContent>
           <div className="relative">
             {waitingForOpponent && !isGameOver && (
               <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-secondary/80 rounded-lg p-4 backdrop-blur-sm">
                  <Users className="h-10 w-10 text-muted-foreground animate-pulse"/>
                  <p className="mt-4 text-center text-muted-foreground font-semibold">Aguardando oponente...</p>
               </div>
            )}
             {isGameOver && (
              <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-background/90 rounded-lg p-4 backdrop-blur-sm animate-in fade-in-0">
                  <div className="text-center space-y-4">
                      {game.winner && (
                          <div className="w-24 h-24 mx-auto animate-in zoom-in-125 duration-500">
                             <PlayerIcon player={game.winner} />
                          </div>
                      )}
                      <h3 className="text-2xl font-bold">{game.isDraw ? "Empate!" : `Vitória de ${game.names[game.winner as Player]}`}</h3>
                      <div className="flex flex-col gap-2">
                         <Button onClick={handlePlayAgain} variant="secondary" size="lg">
                            <RotateCcw className="mr-2 h-4 w-4" />
                            Jogar Novamente
                        </Button>
                        {renderResetScoreSection()}
                      </div>
                  </div>
              </div>
            )}
            <div className="grid grid-cols-3 gap-2 aspect-square">
              {game.board.map((cell, index) => (
                <button
                  key={index}
                  onClick={() => handleCellClick(index)}
                  disabled={cell !== null || playerSymbol !== game.currentPlayer || waitingForOpponent || isGameOver}
                  className="flex items-center justify-center rounded-lg bg-secondary aspect-square p-2 sm:p-4
                            hover:bg-primary/10 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2
                            disabled:cursor-not-allowed disabled:opacity-70 transition-all duration-200"
                  aria-label={`Posição ${index + 1}: ${cell || 'Vazio'}`}
                >
                  {cell && <div className="w-full h-full animate-in zoom-in-75"><PlayerIcon player={cell} /></div>}
                </button>
              ))}
            </div>
           </div>
        </CardContent>
      </Card>
      
      <div className="w-full max-w-sm sm:max-w-md">
        <Alert className={`border-accent bg-accent/10 font-bold text-lg text-center ${isGameOver ? 'invisible' : ''}`}>
          <AlertDescription className="flex items-center justify-center gap-2 text-accent-foreground">
            {!game.winner && !game.isDraw && <Loader2 className="w-5 h-5 animate-spin" />}
            <span className="truncate">{getStatusMessage()}</span>
          </AlertDescription>
        </Alert>
      </div>

    </main>
  );
}
