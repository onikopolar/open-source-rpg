import { useState, useCallback, useRef, useEffect, useMemo } from "react";
import { screenToWorld, worldToScreen } from './ConstantesMesa';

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
  socket?: any;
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

  // Utilitário local para emissão de eventos de socket
  const emitirEventoNevoa = useCallback((evento: string, dados: any, logMensagem?: string) => {
    if (!socket?.connected) {
      console.warn(`[NuvemFOV] Socket não conectado, não emitindo ${evento}`);
      return;
    }
    socket.emit(`tabletop:${evento}`, { tabletopId, ...dados });
  }, [socket, tabletopId]);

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

    const handleNevoaCreated = (data: CamadaNevoa) => {
      if (isMaster) return;
      setCamadasNevoa(prev => {
        if (prev.some(c => c.id === data.id)) return prev;
        return [...prev, { ...data, tipo: 'nevoa' }];
      });
    };

    const handleNevoaUpdated = (data: CamadaNevoa) => {
      if (isMaster) return;
      setCamadasNevoa(prev =>
        prev.map(c => c.id === data.id ? { ...c, ...data } : c)
      );
    };

    const handleNevoaDeleted = (data: { id: string }) => {
      if (isMaster) return;
      setCamadasNevoa(prev => prev.filter(c => c.id !== data.id));
    };

    const handleNevoaMoved = (data: { id: string; x: number; y: number }) => {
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

    const camadaPersistida = await criarCamadaServidor(camada);
    if (!camadaPersistida) return;

    setCamadasNevoa(prev => {
      if (prev.some(c => c.id === camadaPersistida.id)) return prev;
      return [...prev, { ...camadaPersistida, tipo: 'nevoa' }];
    });

    emitirEventoNevoa('nevoaCreated', camadaPersistida, '[NuvemFOV] Emitindo nevoaCreated');
  }, [isMaster, criarCamadaServidor, emitirEventoNevoa]);

  const atualizarCamada = useCallback(async (id: string, alteracoes: Partial<CamadaNevoa>) => {
    if (!isMaster) return;

    setCamadasNevoa(prev => {
      const nova = prev.map(c =>
        c.id === id ? { ...c, ...alteracoes } : c
      );
      const camadaAlterada = nova.find(c => c.id === id);
      if (!camadaAlterada) return prev;

      atualizarCamadaServidor(camadaAlterada);
      emitirEventoNevoa('nevoaUpdated', camadaAlterada, '[NuvemFOV] Emitindo nevoaUpdated');

      return nova;
    });
  }, [isMaster, atualizarCamadaServidor, emitirEventoNevoa]);

  const removerCamada = useCallback(async (id: string) => {
    if (!isMaster) return;

    setCamadasNevoa(prev => prev.filter(c => c.id !== id));

    deletarCamadaServidor(id);
    emitirEventoNevoa('nevoaDeleted', { id }, '[NuvemFOV] Emitindo nevoaDeleted');
  }, [isMaster, deletarCamadaServidor, emitirEventoNevoa]);

  const ativarModoDesenho = useCallback(() => {
    if (!isMaster) return;
    setModoDesenho(true);
  }, [isMaster]);

  const desativarModoDesenho = useCallback(() => {
    if (!isMaster) return;
    setModoDesenho(false);
    setDesenhando(false);
  }, [isMaster]);

  // Usa screenToWorld de ConstantesMesa
  const telaParaMundo = useCallback((telaX: number, telaY: number): PosicaoMundo => {
    const { zoom, position } = uiStateRef.current;
    return screenToWorld(telaX, telaY, zoom, position);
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
      const pos = worldToScreen(area.x, area.y, zoom, position);
      const larguraTela = area.larguraOriginal * area.escala * zoom;
      const alturaTela = area.alturaOriginal * area.escala * zoom;
      context.fillRect(pos.x, pos.y, larguraTela, alturaTela);
    });

    if (desenhando && isMaster) {
      const x1 = Math.min(inicioDesenho.x, fimDesenho.x);
      const y1 = Math.min(inicioDesenho.y, fimDesenho.y);
      const x2 = Math.max(inicioDesenho.x, fimDesenho.x);
      const y2 = Math.max(inicioDesenho.y, fimDesenho.y);
      const pos1 = worldToScreen(x1, y1, zoom, position);
      const largura = (x2 - x1) * zoom;
      const altura = (y2 - y1) * zoom;
      context.strokeStyle = '#ff4444';
      context.lineWidth = 2 / zoom;
      context.setLineDash([5 / zoom, 5 / zoom]);
      context.strokeRect(pos1.x, pos1.y, largura, altura);
      context.setLineDash([]);
    }
  }, [camadasNevoa, desenhando, inicioDesenho, fimDesenho, isMaster]);

  const getCamadaComInfo = useCallback((camada: CamadaNevoa, zoom: number, position: { x: number; y: number }) => {
    const posicaoTela = worldToScreen(camada.x, camada.y, zoom, position);
    const larguraMundo = camada.larguraOriginal * camada.escala;
    const alturaMundo = camada.alturaOriginal * camada.escala;
    return {
      ...camada,
      posicaoTela,
      tamanhoTela: {
        larguraOriginal: camada.larguraOriginal,
        alturaOriginal: camada.alturaOriginal,
        larguraMundo,
        alturaMundo,
        larguraTela: larguraMundo * zoom,
        alturaTela: alturaMundo * zoom,
      }
    };
  }, []);

  // Função interna para verificar se um ponto está dentro de uma camada
  const pontoDentroDaCamada = useCallback((camada: CamadaNevoa, mundoX: number, mundoY: number, tolerancia: number = 0): boolean => {
    const larguraAtual = camada.larguraOriginal * camada.escala;
    const alturaAtual = camada.alturaOriginal * camada.escala;
    return mundoX >= camada.x - tolerancia &&
      mundoX <= camada.x + larguraAtual + tolerancia &&
      mundoY >= camada.y - tolerancia &&
      mundoY <= camada.y + alturaAtual + tolerancia;
  }, []);

  const encontrarCamadaNaPosicao = useCallback((mundoX: number, mundoY: number): CamadaNevoa | null => {
    const TOLERANCIA = 12 / (uiStateRef.current.zoom || 1);
    for (let i = camadasNevoa.length - 1; i >= 0; i--) {
      if (pontoDentroDaCamada(camadasNevoa[i], mundoX, mundoY, TOLERANCIA)) {
        return camadasNevoa[i];
      }
    }
    return null;
  }, [camadasNevoa, pontoDentroDaCamada]);

  const estaCoberto = useCallback((mundoX: number, mundoY: number): boolean => {
    for (let i = 0; i < camadasNevoa.length; i++) {
      if (pontoDentroDaCamada(camadasNevoa[i], mundoX, mundoY)) {
        return true;
      }
    }
    return false;
  }, [camadasNevoa, pontoDentroDaCamada]);

  // Verdadeiro só se o retângulo INTEIRO estiver dentro da névoa.
  // Se qualquer parte estiver descoberta, devolve falso.
  const retanguloCoberto = useCallback((x: number, y: number, largura: number, altura: number): boolean => {
    const x2 = x + largura;
    const y2 = y + altura;

    const sobrepostas = camadasNevoa.filter(c => {
      const w = c.larguraOriginal * c.escala;
      const h = c.alturaOriginal * c.escala;
      return c.x < x2 && c.x + w > x && c.y < y2 && c.y + h > y;
    });
    if (sobrepostas.length === 0) return false;

    const limitar = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);
    const xs = [x, x2];
    const ys = [y, y2];
    for (const c of sobrepostas) {
      const w = c.larguraOriginal * c.escala;
      const h = c.alturaOriginal * c.escala;
      xs.push(limitar(c.x, x, x2), limitar(c.x + w, x, x2));
      ys.push(limitar(c.y, y, y2), limitar(c.y + h, y, y2));
    }
    xs.sort((a, b) => a - b);
    ys.sort((a, b) => a - b);

    // Cada célula entre bordas vizinhas precisa estar dentro de alguma camada.
    for (let i = 0; i < xs.length - 1; i++) {
      if (xs[i + 1] - xs[i] <= 0) continue;
      const cx = (xs[i] + xs[i + 1]) / 2;
      for (let j = 0; j < ys.length - 1; j++) {
        if (ys[j + 1] - ys[j] <= 0) continue;
        const cy = (ys[j] + ys[j + 1]) / 2;
        if (!sobrepostas.some(c => pontoDentroDaCamada(c, cx, cy))) return false;
      }
    }
    return true;
  }, [camadasNevoa, pontoDentroDaCamada]);

  return useMemo(() => ({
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
      return worldToScreen(mundoX, mundoY, zoom, position);
    },
    setUIStateRef,
    registrarCallbackRender: () => { },
    renderizarNevoa,
    getCamadaComInfo,
    encontrarCamadaNaPosicao,
    estaCoberto,
    retanguloCoberto
  }), [
    modoDesenho, camadasNevoa, desenhando, inicioDesenho, fimDesenho,
    ativarModoDesenho, desativarModoDesenho, iniciarDesenho, atualizarDesenho,
    finalizarDesenho, limparTudo, desfazer, deletarCamada, atualizarEscalaCamada,
    atualizarPosicaoCamada, telaParaMundo, setUIStateRef, renderizarNevoa,
    getCamadaComInfo, encontrarCamadaNaPosicao, estaCoberto, retanguloCoberto
  ]);
}