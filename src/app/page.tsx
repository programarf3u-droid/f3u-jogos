"use client";

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { doc, setDoc, serverTimestamp, collection } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Loader2, Swords } from 'lucide-react';
import { useToast } from "@/hooks/use-toast";
import type { Player } from '@/lib/game-logic';

export default function HomePage() {
  const [gameIdInput, setGameIdInput] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [startingPlayer, setStartingPlayer] = useState<Player>('X');

  const router = useRouter();
  const { toast } = useToast();

  useEffect(() => {
    setStartingPlayer(Math.random() < 0.5 ? 'X' : 'O');
  }, []);

  const handleCreateGame = async () => {
    setIsCreating(true);
    const newGameRef = doc(collection(db, 'games'));
    try {
      await setDoc(newGameRef, {
        board: Array(9).fill(null),
        currentPlayer: startingPlayer,
        players: { X: null, O: null },
        names: { X: 'Jogador X', O: 'Jogador O' },
        scores: { X: 0, O: 0 },
        winner: null,
        isDraw: false,
        createdAt: serverTimestamp(),
        startedBy: startingPlayer,
        scoreResetRequest: null,
        matchCount: 1, // Initialize match count
      });
      router.push(`/game/${newGameRef.id}`);
    } catch (error) {
      console.error("Error creating game:", error);
      toast({
        title: "Erro ao criar jogo",
        description: "Não foi possível criar um novo jogo. Tente novamente.",
        variant: "destructive",
      });
      setIsCreating(false);
    }
  };

  const handleJoinGame = (e: React.FormEvent) => {
    e.preventDefault();
    if (gameIdInput.trim()) {
      router.push(`/game/${gameIdInput.trim()}`);
    }
  };

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md shadow-2xl animate-in fade-in-50 zoom-in-95 duration-500">
        <CardHeader className="text-center">
          <div className="flex justify-center items-center gap-3 mb-2">
            <Swords className="w-8 h-8 text-primary" />
            <h1 className="text-3xl font-headline font-bold">Jogo da Velha Realtime</h1>
          </div>
          <CardDescription>Crie um novo jogo ou junte-se a uma partida existente.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <Button onClick={handleCreateGame} disabled={isCreating} className="w-full font-bold text-lg py-6">
              {isCreating ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : null}
              Criar Novo Jogo
            </Button>
            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <Separator />
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-card px-2 text-muted-foreground">
                  Ou
                </span>
              </div>
            </div>
            <form onSubmit={handleJoinGame} className="space-y-3">
              <div className="space-y-1">
                 <Label htmlFor="gameId">ID do Jogo</Label>
                 <Input
                  id="gameId"
                  placeholder="Cole o ID do jogo aqui"
                  value={gameIdInput}
                  onChange={(e) => setGameIdInput(e.target.value)}
                  disabled={isCreating}
                />
              </div>
              <Button type="submit" variant="secondary" className="w-full" disabled={isCreating || !gameIdInput.trim()}>
                Entrar no Jogo
              </Button>
            </form>
          </div>
        </CardContent>
        <CardFooter>
            <p className="text-xs text-muted-foreground text-center w-full">Desenvolvido com Next.js e Firebase.</p>
        </CardFooter>
      </Card>
    </main>
  );
}
