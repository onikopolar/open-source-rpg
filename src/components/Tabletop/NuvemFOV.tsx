import { useState, useCallback, useRef, useEffect } from "react";

// Tipos locais temporários (substituir por tipos reais quando possível)
type CamadaNevoa = {
  id: string;
  x: number;
  y: number;
  larguraOriginal: number;
  alturaOriginal: number;
  escala: number;
  tipo?: string;
  nome?: string;
  [key: string]: any;
};

type PosicaoMundo = { x: number; y: number };

interface NuvemFOVProps {
  isMaster?: boolean;
  socket?: any; // substituir por tipo do socket quando disponível
  tabletopId: string;
  onRenderCallback?: () => void;
}

export function useNuvemFOV({
  isMaster = false,
  socket,
  tabletopId,
  onRenderCallback
}: NuvemFOVProps) {
  const [modoDesenho, setModoDesenho] = useState<boolean>(false);
  const [camadasNevoa, setCamadasNevoa] = useState<CamadaNevoa[]>([]);
  const [desenhando, setDesenhando] = useState<boolean>(false);
  const [inicioDesenho, setInicioDesenho] = useState<PosicaoMundo>({ x: 0, y: 0 });
  const [fimDesenho, setFimDesenho] = useState<PosicaoMundo>({ x: 0, y: 0 });

  const rafRef = useRef<number | null>(null);
  const uiStateRef = useRef<{ zoom: number; position: { x: number; y: number } }>({ zoom: 1, position: { x: 0, y: 0 } });
  const initialLoadDone = useRef<boolean>(false);

  const camadasNevoaRef = useRef<CamadaNevoa[]>([]);
  const desenhandoRef = useRef<boolean>(false);
  const inicioDesenhoRef = useRef<PosicaoMundo>({ x: 0, y: 0 });
  const fimDesenhoRef = useRef<PosicaoMundo>({ x: 0, y: 0 });

  const onRenderCallbackRef = useRef<(() => void) | undefined>(onRenderCallback);
  useEffect(() => {
    onRenderCallbackRef.current = onRenderCallback;
  }, [onRenderCallback]);

  const dispararRender = useCallback(() => {
    if (onRenderCallbackRef.current) onRenderCallbackRef.current();
  }, []);

  useEffect(() => {
    camadasNevoaRef.current = camadasNevoa;
    dispararRender();
  }, [camadasNevoa, dispararRender]);

  useEffect(() => {
    desenhandoRef.current = desenhando;
  }, [desenhando]);

  useEffect(() => {
    inicioDesenhoRef.current = inicioDesenho;
  }, [inicioDesenho]);

  useEffect(() => {
    fimDesenhoRef.current = fimDesenho;
  }, [fimDesenho]);

  const criarCamadaServidor = useCallback(async (camada: CamadaNevoa): Promise<CamadaNevoa | null> => {
    if (!isMaster) return null;
    try {
      const response = await fetch('/api/Tabletop/nevoa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nome: camada.nome || 'Camada de Névoa',
          x: camada.x,
          y: camada.y,
          escala: camada.escala,
          larguraOriginal: camada.larguraOriginal,
          alturaOriginal: camada.alturaOriginal,
          imageData: null
        })
      });
      const data = await response.json();
      if (response.ok) {
        console.log('[NuvemFOV] Camada criada no servidor:', data.id);
        return data as CamadaNevoa;
      }
      console.error('[NuvemFOV] Erro ao criar camada:', data.error);
      return null;
    } catch (error) {
      console.error('[NuvemFOV] Erro na requisição POST:', error);
      return null;
    }
  }, [isMaster]);

  const atualizarCamadaServidor = useCallback(async (camada: CamadaNevoa): Promise<CamadaNevoa | null> => {
    if (!isMaster) return null;
    try {
      const response = await fetch(`/api/Tabletop/nevoa/${camada.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          x: camada.x,
          y: camada.y,
          escala: camada.escala
        })
      });
      const data = await response.json();
      if (response.ok) {
        console.log('[NuvemFOV] Camada atualizada no servidor:', camada.id);
        return data as CamadaNevoa;
      }
      console.error('[NuvemFOV] Erro ao atualizar camada:', data.error);
      return null;
    } catch (error) {
      console.error('[NuvemFOV] Erro na requisição PUT:', error);
      return null;
    }
  }, [isMaster]);

  const deletarCamadaServidor = useCallback(async (id: string): Promise<boolean> => {
    if (!isMaster) return false;
    try {
      const response = await fetch(`/api/Tabletop/nevoa/${id}`, {
        method: 'DELETE'
      });
      if (response.ok) {
        console.log('[NuvemFOV] Camada deletada do servidor:', id);
        return true;
      }
      const data = await response.json();
      console.error('[NuvemFOV] Erro ao deletar camada:', data.error);
      return false;
    } catch (error) {
      console.error('[NuvemFOV] Erro na requisição DELETE:', error);
      return false;
    }
  }, [isMaster]);

  useEffect(() => {
    if (!socket) return;

    const joinRoom = () => {
      socket.emit('tabletop:join', { tabletopId });
    };

    if (!socket.connected) {
      socket.on('connect', joinRoom);
      socket.on('reconnect', joinRoom);
      return;
    }

    joinRoom();

    socket.on('reconnect', joinRoom);

    return () => {
      socket.off('connect', joinRoom);
      socket.off('reconnect', joinRoom);
    };
  }, [socket, tabletopId]);

  useEffect(() => {
    if (!socket) return;

    const handleNevoaCreated = (data: CamadaNevoa) => {
      console.log('[NuvemFOV] nevoaCreated recebido:', data);
      if (isMaster) return;
      setCamadasNevoa(prev => {
        if (prev.some(c => c.id === data.id)) return prev;
        return [...prev, { ...data, tipo: 'nevoa' }];
      });
    };

    const handleNevoaUpdated = (data: CamadaNevoa) => {
      console.log('[NuvemFOV] nevoaUpdated recebido:', data, 'escala:', data.escala, 'x:', data.x, 'y:', data.y);
      if (isMaster) return;
      setCamadasNevoa(prev =>
        prev.map(c => c.id === data.id ? { ...c, ...data } : c)
      );
    };

    const handleNevoaDeleted = (data: { id: string }) => {
      console.log('[NuvemFOV] nevoaDeleted recebido:', data);
      if (isMaster) return;
      setCamadasNevoa(prev => prev.filter(c => c.id !== data.id));
    };

    const handleNevoaMoved = (data: { id: string; x: number; y: number }) => {
      console.log('[NuvemFOV] nevoaMoved recebido:', data);
      if (isMaster) return;
      setCamadasNevoa(prev =>
        prev.map(c => c.id === data.id ? { ...c, x: data.x, y: data.y } : c)
      );
    };

    socket.on('tabletop:nevoaCreated', handleNevoaCreated);
    socket.on('tabletop:nevoaUpdated', handleNevoaUpdated);
    socket.on('tabletop:nevoaDeleted', handleNevoaDeleted);
    socket.on('tabletop:nevoaMoved', handleNevoaMoved);

    return () => {
      socket.off('tabletop:nevoaCreated', handleNevoaCreated);
      socket.off('tabletop:nevoaUpdated', handleNevoaUpdated);
      socket.off('tabletop:nevoaDeleted', handleNevoaDeleted);
      socket.off('tabletop:nevoaMoved', handleNevoaMoved);
    };
  }, [socket, isMaster]);

  useEffect(() => {
    if (initialLoadDone.current) return;
    initialLoadDone.current = true;

    const carregarCamadas = async () => {
      try {
        const response = await fetch('/api/Tabletop/nevoa');
        const data = await response.json();
        if (response.ok) {
          setCamadasNevoa(data.map((c: any) => ({ ...c, tipo: 'nevoa' })));
        } else {
          console.error('[NuvemFOV] Erro ao carregar camadas:', data.error);
        }
      } catch (error) {
        console.error('[NuvemFOV] Erro na requisição GET:', error);
      }
    };

    carregarCamadas();
  }, []);

  const adicionarCamada = useCallback(async (camada: CamadaNevoa) => {
    if (!isMaster) return;

    console.log('[NuvemFOV] adicionarCamada chamado:', camada);
    const camadaPersistida = await criarCamadaServidor(camada);
    if (!camadaPersistida) return;

    setCamadasNevoa(prev => {
      if (prev.some(c => c.id === camadaPersistida.id)) return prev;
      return [...prev, { ...camadaPersistida, tipo: 'nevoa' }];
    });

    console.log('[NuvemFOV] Emitindo nevoaCreated, socket conectado?', socket?.connected);
    if (socket?.connected) {
      socket.emit('tabletop:nevoaCreated', { tabletopId, ...camadaPersistida });
    } else {
      console.warn('[NuvemFOV] Socket não conectado, não emitindo evento');
    }
  }, [isMaster, criarCamadaServidor, socket, tabletopId]);

  const atualizarCamada = useCallback(async (id: string, alteracoes: Partial<CamadaNevoa>) => {
    if (!isMaster) return;

    console.log('[NuvemFOV] atualizarCamada chamado:', id, alteracoes);
    setCamadasNevoa(prev => {
      const nova = prev.map(c =>
        c.id === id ? { ...c, ...alteracoes } : c
      );
      const camadaAlterada = nova.find(c => c.id === id);
      if (!camadaAlterada) return prev;

      atualizarCamadaServidor(camadaAlterada);

      console.log('[NuvemFOV] Emitindo nevoaUpdated, socket conectado?', socket?.connected);
      if (socket?.connected) {
        socket.emit('tabletop:nevoaUpdated', { tabletopId, ...camadaAlterada });
      } else {
        console.warn('[NuvemFOV] Socket não conectado, não emitindo evento');
      }

      return nova;
    });
  }, [isMaster, atualizarCamadaServidor, socket, tabletopId]);

  const removerCamada = useCallback(async (id: string) => {
    if (!isMaster) return;

    console.log('[NuvemFOV] removerCamada chamado:', id);
    setCamadasNevoa(prev => prev.filter(c => c.id !== id));

    deletarCamadaServidor(id);

    console.log('[NuvemFOV] Emitindo nevoaDeleted, socket conectado?', socket?.connected);
    if (socket?.connected) {
      socket.emit('tabletop:nevoaDeleted', { tabletopId, id });
    } else {
      console.warn('[NuvemFOV] Socket não conectado, não emitindo evento');
    }
  }, [isMaster, deletarCamadaServidor, socket, tabletopId]);

  const ativarModoDesenho = useCallback(() => {
    if (!isMaster) return;
    setModoDesenho(true);
  }, [isMaster]);

  const desativarModoDesenho = useCallback(() => {
    if (!isMaster) return;
    setModoDesenho(false);
    setDesenhando(false);
  }, [isMaster]);

  const telaParaMundo = useCallback((telaX: number, telaY: number): PosicaoMundo => {
    const { zoom, position } = uiStateRef.current;
    return {
      x: (telaX - position.x) / zoom,
      y: (telaY - position.y) / zoom
    };
  }, []);

  const iniciarDesenho = useCallback((telaX: number, telaY: number) => {
    if (!isMaster || !modoDesenho) return;
    const mundo = telaParaMundo(telaX, telaY);
    setDesenhando(true);
    setInicioDesenho(mundo);
    setFimDesenho(mundo);
  }, [isMaster, modoDesenho, telaParaMundo]);

  const atualizarDesenho = useCallback((telaX: number, telaY: number) => {
    if (!isMaster || !desenhando) return;
    const mundo = telaParaMundo(telaX, telaY);
    setFimDesenho(mundo);
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      dispararRender();
      rafRef.current = null;
    });
  }, [isMaster, desenhando, telaParaMundo, dispararRender]);

  const finalizarDesenho = useCallback(() => {
    if (!isMaster || !desenhando) return;

    const x1 = Math.min(inicioDesenho.x, fimDesenho.x);
    const y1 = Math.min(inicioDesenho.y, fimDesenho.y);
    const x2 = Math.max(inicioDesenho.x, fimDesenho.x);
    const y2 = Math.max(inicioDesenho.y, fimDesenho.y);
    const largura = x2 - x1;
    const altura = y2 - y1;

    if (Math.abs(largura) > 20 && Math.abs(altura) > 20) {
      const novaCamada: CamadaNevoa = {
        id: String(Date.now() + Math.random()),
        x: x1,
        y: y1,
        larguraOriginal: largura,
        alturaOriginal: altura,
        escala: 1.0,
        tipo: 'nevoa'
      };
      adicionarCamada(novaCamada);
    } else {
      console.log('[NuvemFOV] desenho ignorado (área muito pequena)');
    }

    setDesenhando(false);
    dispararRender();
  }, [isMaster, desenhando, inicioDesenho, fimDesenho, adicionarCamada, dispararRender]);

  const limparTudo = useCallback(() => {
    if (!isMaster) return;
    camadasNevoa.forEach(camada => {
      removerCamada(camada.id);
    });
  }, [isMaster, camadasNevoa, removerCamada]);

  const desfazer = useCallback(() => {
    if (!isMaster) return;
    const ultima = camadasNevoa[camadasNevoa.length - 1];
    if (ultima) removerCamada(ultima.id);
  }, [isMaster, camadasNevoa, removerCamada]);

  const deletarCamada = useCallback((id: string) => {
    if (!isMaster) return;
    removerCamada(id);
  }, [isMaster, removerCamada]);

  const atualizarEscalaCamada = useCallback((id: string, novaEscala: number) => {
    atualizarCamada(id, { escala: novaEscala });
  }, [atualizarCamada]);

  const atualizarPosicaoCamada = useCallback((id: string, novaX: number, novaY: number) => {
    atualizarCamada(id, { x: novaX, y: novaY });
  }, [atualizarCamada]);

  const setUIStateRef = useCallback((zoom: number, position: { x: number; y: number }) => {
    uiStateRef.current = { zoom, position };
  }, []);

  const renderizarNevoa = useCallback((context: CanvasRenderingContext2D, zoom: number, position: { x: number; y: number }) => {
    uiStateRef.current = { zoom, position };
    const alpha = isMaster ? 0.6 : 1.0;
    context.fillStyle = `rgba(0, 0, 0, ${alpha})`;
    camadasNevoa.forEach(area => {
      const larguraMundo = area.larguraOriginal * area.escala;
      const alturaMundo = area.alturaOriginal * area.escala;
      const telaX = area.x * zoom + position.x;
      const telaY = area.y * zoom + position.y;
      const telaLargura = larguraMundo * zoom;
      const telaAltura = alturaMundo * zoom;
      context.fillRect(telaX, telaY, telaLargura, telaAltura);
    });

    if (desenhando && isMaster) {
      const x1 = Math.min(inicioDesenho.x, fimDesenho.x);
      const y1 = Math.min(inicioDesenho.y, fimDesenho.y);
      const x2 = Math.max(inicioDesenho.x, fimDesenho.x);
      const y2 = Math.max(inicioDesenho.y, fimDesenho.y);
      const telaX = x1 * zoom + position.x;
      const telaY = y1 * zoom + position.y;
      const telaLargura = (x2 - x1) * zoom;
      const telaAltura = (y2 - y1) * zoom;
      context.strokeStyle = '#ff4444';
      context.lineWidth = 2 / zoom;
      context.setLineDash([5 / zoom, 5 / zoom]);
      context.strokeRect(telaX, telaY, telaLargura, telaAltura);
      context.setLineDash([]);
    }
  }, [camadasNevoa, desenhando, inicioDesenho, fimDesenho, isMaster]);

  const getCamadaComInfo = useCallback((camada: CamadaNevoa, zoom: number, position: { x: number; y: number }) => {
    const larguraMundo = camada.larguraOriginal * camada.escala;
    const alturaMundo = camada.alturaOriginal * camada.escala;
    const posicaoTela = {
      x: (camada.x * zoom) + position.x,
      y: (camada.y * zoom) + position.y
    };
    const larguraTela = larguraMundo * zoom;
    const alturaTela = alturaMundo * zoom;
    return {
      ...camada,
      posicaoTela,
      tamanhoTela: {
        larguraOriginal: camada.larguraOriginal,
        alturaOriginal: camada.alturaOriginal,
        larguraMundo,
        alturaMundo,
        larguraTela,
        alturaTela
      }
    };
  }, []);

  const encontrarCamadaNaPosicao = useCallback((mundoX: number, mundoY: number): CamadaNevoa | null => {
    const TOLERANCIA = 12 / (uiStateRef.current.zoom || 1);
    for (let i = camadasNevoa.length - 1; i >= 0; i--) {
      const camada = camadasNevoa[i];
      const larguraAtual = camada.larguraOriginal * camada.escala;
      const alturaAtual = camada.alturaOriginal * camada.escala;
      const dentro = mundoX >= camada.x - TOLERANCIA &&
        mundoX <= camada.x + larguraAtual + TOLERANCIA &&
        mundoY >= camada.y - TOLERANCIA &&
        mundoY <= camada.y + alturaAtual + TOLERANCIA;
      if (dentro) return camada;
    }
    return null;
  }, [camadasNevoa]);

  const estaCoberto = useCallback((mundoX: number, mundoY: number): boolean => {
    for (let i = 0; i < camadasNevoa.length; i++) {
      const area = camadasNevoa[i];
      const larguraAtual = area.larguraOriginal * area.escala;
      const alturaAtual = area.alturaOriginal * area.escala;
      const dentro = mundoX >= area.x &&
        mundoX <= area.x + larguraAtual &&
        mundoY >= area.y &&
        mundoY <= area.y + alturaAtual;
      if (dentro) return true;
    }
    return false;
  }, [camadasNevoa]);

  return {
    modoDesenho,
    camadasNevoa,
    setCamadasNevoa,
    desenhando,
    inicioDesenho,
    fimDesenho,
    ativarModoDesenho,
    desativarModoDesenho,
    iniciarDesenho,
    atualizarDesenho,
    finalizarDesenho,
    limparTudo,
    desfazer,
    deletarCamada,
    atualizarEscalaCamada,
    atualizarPosicaoCamada,
    telaParaMundo,
    mundoParaTela: (mundoX: number, mundoY: number): PosicaoMundo => {
      const { zoom, position } = uiStateRef.current;
      return { x: mundoX * zoom + position.x, y: mundoY * zoom + position.y };
    },
    setUIStateRef,
    registrarCallbackRender: () => { },
    renderizarNevoa,
    getCamadaComInfo,
    encontrarCamadaNaPosicao,
    estaCoberto
  };
}