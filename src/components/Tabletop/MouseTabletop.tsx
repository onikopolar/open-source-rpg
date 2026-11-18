import { useCallback, useRef } from "react";
import {
  getTokenScreenPos,
  getTokenScreenSize,
  detectarResizeHandle,
  isTokenBlocked,
  calcularBoundingBoxTela,
  calcularBoundingBoxMundo,
  encontrarBolinhaSobMouse,
} from './UtilitariosToken';
import { screenToWorld } from './ConstantesMesa';

const MOVE_THRESHOLD = 5;
const THROTTLE_MS = 50;

// Tipos temporários (serão substituídos pelos tipos reais quando os hooks forem convertidos)
type Token = any;
type CamadaNevoa = any;
type EstadoUI = any;
type TokenComInfo = any;
type CamadaComInfo = any;

interface MouseTabletopProps {
  containerRef: React.RefObject<HTMLDivElement | null>;
  dragStartRef: React.MutableRefObject<{ x: number; y: number }>;
  resizeStartStateRef: React.MutableRefObject<any>;
  isDraggingRef: React.MutableRefObject<boolean>;
  dragInProgressRef: React.MutableRefObject<boolean>;
  resizeInProgressRef: React.MutableRefObject<boolean>;
  teveMovimentoRef: React.MutableRefObject<boolean>;
  isRightClickDragRef: React.MutableRefObject<boolean>;
  rafRef: React.MutableRefObject<number | null>;
  uiState: EstadoUI;
  uiStateRef: React.MutableRefObject<EstadoUI>;
  uiDispatch: React.Dispatch<any>;
  tokensState: Token[];
  emitirSelecao: (tokenId: string) => void;
  emitirDragStart: (tokenId: string) => void;
  tokensComInfo: TokenComInfo[];
  camadasComInfo: CamadaComInfo[];
  converterMouseParaMundo: (mouseX: number, mouseY: number) => { x: number; y: number };
  verificarSeMouseSobreToken: (mouseX: number, mouseY: number, botao: string) => any;
  tokenEstaNaAreaSelecao: (token: TokenComInfo, area: any) => boolean;
  restringirPosicao: (x: number, y: number) => { x: number; y: number };
  processarArrastoToken: (...args: any[]) => Token[];
  processarRedimensionamento: (...args: any[]) => Token[];
  setStateDirect: (tokens: Token[]) => void;
  dragPreviewRef?: React.MutableRefObject<Token[] | null>;
  agendarRender?: () => void;
  atualizarToken: (tokenId: string, dados: any) => Promise<any>;
  fov: any;
  trazerTokenParaFrente: (tokenId: string) => void;
  socket: any;
  tabletopId: string;
  salvarToken: (tokenId: string, dados: any) => void;
  emitirTokenMoved: (tokenId: string, dados: any) => void;
  emitirDragEnd: (tokenId: string) => void;
  isMaster: boolean;
  iniciarCapturaArrasto: () => void;
  finalizarCapturaArrasto: () => void;
}

export function useMouseTabletop({
  containerRef,
  dragStartRef,
  resizeStartStateRef,
  isDraggingRef,
  dragInProgressRef,
  resizeInProgressRef,
  teveMovimentoRef,
  isRightClickDragRef,
  rafRef,
  uiState,
  uiStateRef,
  uiDispatch,
  tokensState,
  emitirSelecao,
  emitirDragStart,
  tokensComInfo,
  camadasComInfo,
  converterMouseParaMundo,
  verificarSeMouseSobreToken,
  tokenEstaNaAreaSelecao,
  restringirPosicao,
  processarArrastoToken,
  processarRedimensionamento,
  setStateDirect,
  dragPreviewRef,
  agendarRender,
  atualizarToken,
  fov,
  trazerTokenParaFrente,
  socket,
  tabletopId,
  salvarToken,
  emitirTokenMoved,
  emitirDragEnd,
  isMaster,
  iniciarCapturaArrasto,
  finalizarCapturaArrasto,
}: MouseTabletopProps) {

  const ultimoEmitRef = useRef<number>(0);
  const ultimoEmitCamadaRef = useRef<number>(0);
  const dragStartEmitidoRef = useRef<boolean>(false);
  const movimentoIniciadoRef = useRef<boolean>(false);

  // Utilitário de throttle para evitar repetição
  const podeEmitir = useCallback((ultimoRef: React.MutableRefObject<number>, throttleMs: number): boolean => {
    const agora = Date.now();
    if (agora - ultimoRef.current >= throttleMs) {
      ultimoRef.current = agora;
      return true;
    }
    return false;
  }, []);

  const iniciarRedimensionamento = useCallback((token: Token, indice: number, canto: string, offset: { x: number; y: number }, isGroupResize: boolean = false, boundingBoxGrupo: any = null) => {
    const larguraMundo = (token.larguraOriginal || 50) * (token.escala || 1);
    const alturaMundo = (token.alturaOriginal || 50) * (token.escala || 1);

    resizeStartStateRef.current = {
      tokenIndice: indice,
      escalaInicial: token.escala || 1,
      isGroupResize
    };

    uiDispatch({
      type: 'START_RESIZE',
      payload: {
        token,
        indice,
        canto,
        tamanhoInicial: {
          largura: larguraMundo,
          altura: alturaMundo,
          escala: token.escala || 1
        },
        boundingBoxGrupo,
        offset,
        isGroupResize
      }
    });

    if (isMaster && iniciarCapturaArrasto && (!token.tipo || token.tipo !== 'nevoa')) {
      iniciarCapturaArrasto();
    }
  }, [uiDispatch, resizeStartStateRef, isMaster, iniciarCapturaArrasto]);

  const iniciarArrastoToken = useCallback((tokenInfo: any, offsetX: number, offsetY: number) => {
    uiDispatch({
      type: 'START_TOKEN_DRAG',
      payload: {
        tokenInfo,
        offset: { x: offsetX, y: offsetY }
      }
    });

    isDraggingRef.current = true;
    dragInProgressRef.current = true;
  }, [uiDispatch, isDraggingRef, dragInProgressRef]);

  const finalizarArrasto = useCallback(() => {
    const previewFinal = dragPreviewRef?.current ?? null;
    if (previewFinal) { dragPreviewRef!.current = null; setStateDirect(previewFinal); }
    const fonteTokens = previewFinal ?? tokensState;
    if (dragInProgressRef.current && (uiState.tokenSendoArrastado || uiState.camadaSendoArrastada || uiState.tokensSelecionados.length > 0)) {
      if (uiState.tokenSendoArrastado) {
        const tokenId = uiState.tokenSendoArrastado.token.id;
        const tokenData = fonteTokens.find((t: Token) => t.id === tokenId);
        if (tokenData) {
          if (emitirDragEnd) emitirDragEnd(tokenId);
          if (salvarToken) salvarToken(tokenId, { x: tokenData.x, y: tokenData.y });
        }
      }

      uiDispatch({
        type: 'SET_FEEDBACK',
        payload: {
          message: uiState.tokensSelecionados.length > 1 ? 'Itens movidos' : 'Item movido',
          type: 'success',
        },
      });

      if (teveMovimentoRef.current) {
        uiDispatch({ type: 'SELECT_TOKEN', payload: null });
        uiDispatch({ type: 'SELECT_CAMADA', payload: null });
      }

      if (teveMovimentoRef.current && isMaster && finalizarCapturaArrasto) {
        finalizarCapturaArrasto();
      }

      dragInProgressRef.current = false;
      teveMovimentoRef.current = false;
    }
  }, [uiState, tokensState, emitirDragEnd, salvarToken, uiDispatch, teveMovimentoRef, dragInProgressRef, isMaster, finalizarCapturaArrasto, dragPreviewRef, setStateDirect]);

  const handleMouseDown = useCallback((event: React.MouseEvent<HTMLDivElement>) => {
    const container = containerRef.current;
    if (!container) return;

    const rect = container.getBoundingClientRect();
    const mouseX = event.clientX - rect.left;
    const mouseY = event.clientY - rect.top;

    if (uiState.ignoreMouseMove) {
      uiDispatch({ type: 'SET_IGNORE_MOUSE_MOVE', payload: false });
    }

    if (fov.modoDesenho && event.button === 0) {
      event.preventDefault();
      fov.iniciarDesenho(mouseX, mouseY);
      return;
    }

    if (event.button === 2) {
      event.preventDefault();

      const tokenSobre = verificarSeMouseSobreToken(mouseX, mouseY, 'direito');
      if (tokenSobre) {
        const tokenBloqueado = isTokenBlocked(tokenSobre.token.id, tokenSobre.token, uiState.tokensBloqueados, isMaster, fov);
        uiDispatch({
          type: 'SET_MOUSE_DOWN_INFO',
          payload: {
            token: tokenSobre,
            mouseX, mouseY,
            timestamp: Date.now(),
            tokenIndice: tokenSobre.indice,
            isRightClick: true,
            isBlocked: tokenBloqueado
          }
        });
        uiDispatch({ type: 'SET_UI_STATE', payload: { isClickingToken: true, isDragging: true } });
        dragStartRef.current = { x: event.clientX - uiState.position.x, y: event.clientY - uiState.position.y };
        isRightClickDragRef.current = true;
        return;
      }

      const { x: mundoX, y: mundoY } = converterMouseParaMundo(mouseX, mouseY);
      const camada = fov.encontrarCamadaNaPosicao(mundoX, mundoY);
      if (camada && isMaster) {
        uiDispatch({
          type: 'SET_MOUSE_DOWN_INFO',
          payload: {
            camada,
            mouseX, mouseY,
            timestamp: Date.now(),
            isRightClick: true,
            isFogClick: true
          }
        });
        uiDispatch({ type: 'SET_UI_STATE', payload: { isDragging: true } });
        dragStartRef.current = { x: event.clientX - uiState.position.x, y: event.clientY - uiState.position.y };
        isRightClickDragRef.current = true;
        return;
      }

      uiDispatch({ type: 'SET_UI_STATE', payload: { isDragging: true } });
      dragStartRef.current = { x: event.clientX - uiState.position.x, y: event.clientY - uiState.position.y };
      isRightClickDragRef.current = true;
      return;
    }

    if (event.button === 0 && !fov.modoDesenho) {

      // Detecção unificada de bolinhas de redimensionamento (apenas itens selecionados)
      const itensSelecionados = [];
      if (uiState.tokenSelecionado !== null) {
        const tokenInfo = tokensComInfo[uiState.tokenSelecionado];
        if (tokenInfo) itensSelecionados.push(tokenInfo);
      }
      if (uiState.camadaSelecionada !== null) {
        const camadaInfo = camadasComInfo[uiState.camadaSelecionada];
        if (camadaInfo) itensSelecionados.push(camadaInfo);
      }
      const bolinha = encontrarBolinhaSobMouse(mouseX, mouseY, itensSelecionados, uiState.zoom, isMaster);
      if (bolinha) {
        const itemOriginal = bolinha.tipo === 'nevoa' ? fov.camadasNevoa[bolinha.indice] : tokensState[bolinha.indice];
        if (itemOriginal) {
          iniciarRedimensionamento(
            { ...itemOriginal, indice: bolinha.indice, tipo: bolinha.tipo, nome: bolinha.tipo === 'nevoa' ? 'Névoa' : itemOriginal.nome },
            bolinha.indice,
            bolinha.canto,
            {
              x: mouseX - bolinha.item.posicaoTela.x,
              y: mouseY - bolinha.item.posicaoTela.y,
            }
          );
          event.preventDefault();
          return;
        }
      }

      const tokenSobre = verificarSeMouseSobreToken(mouseX, mouseY, 'esquerdo');

      teveMovimentoRef.current = false;
      dragStartEmitidoRef.current = false;
      movimentoIniciadoRef.current = false;

      if (tokenSobre) {
        const fazParteDeGrupo = uiState.tokensSelecionados.length > 1 &&
          uiState.tokensSelecionados.includes(tokenSobre.indice);

        if (!fazParteDeGrupo) {
          const tokenBloqueado = isTokenBlocked(tokenSobre.token.id, tokenSobre.token, uiState.tokensBloqueados, isMaster, fov);
          if (tokenBloqueado) {
            uiDispatch({ type: 'SET_FEEDBACK', payload: { message: 'Token bloqueado', type: 'warning' } });
            event.preventDefault();
            return;
          }

          const tokenId = tokenSobre.token.id;
          const indiceAtual = tokenSobre.indice;

          const posicao = { x: tokenSobre.telaX, y: tokenSobre.telaY };
          const dimensoes = { largura: tokenSobre.larguraTela, altura: tokenSobre.alturaTela };
          const tokenRotacao = tokensComInfo[tokenSobre.indice]?.rotacao || 0;
          const canto = detectarResizeHandle(mouseX, mouseY, posicao.x, posicao.y, dimensoes.largura, dimensoes.altura, uiState.zoom, tokenRotacao);

          if (canto) {
            iniciarRedimensionamento(tokenSobre.token, indiceAtual, canto, { x: mouseX - posicao.x, y: mouseY - posicao.y });
            event.preventDefault();
            return;
          }

          uiDispatch({ type: 'SELECT_TOKEN', payload: indiceAtual });

          if (emitirSelecao && !dragInProgressRef.current && !resizeInProgressRef.current) {
            emitirSelecao(tokenId);
          }

          iniciarArrastoToken(
            { token: tokenSobre.token, indice: indiceAtual, telaX: tokenSobre.telaX, telaY: tokenSobre.telaY, isGroupDrag: false },
            mouseX - tokenSobre.telaX,
            mouseY - tokenSobre.telaY
          );

          if (trazerTokenParaFrente) {
            trazerTokenParaFrente(tokenId);
          }

          if (isMaster && iniciarCapturaArrasto) {
            iniciarCapturaArrasto();
          }
          event.preventDefault();
          return;
        }
      }

      if (!tokenSobre) {
        const { x: mundoX, y: mundoY } = converterMouseParaMundo(mouseX, mouseY);
        const camadaEncontrada = fov.encontrarCamadaNaPosicao(mundoX, mundoY);
        if (camadaEncontrada && isMaster) {
          const itemComInfo = camadasComInfo.find((c: CamadaComInfo) => c.id === camadaEncontrada.id);
          if (!itemComInfo) return;

          if (uiState.camadasBloqueadas?.[camadaEncontrada.id]) {
            uiDispatch({ type: 'SELECT_CAMADA', payload: itemComInfo.indice });
            uiDispatch({ type: 'SET_FEEDBACK', payload: { message: 'Camada bloqueada', type: 'warning' } });
            event.preventDefault();
            return;
          }

          const indiceCamada = itemComInfo.indice;
          const itemClicado = { ...camadaEncontrada, indice: indiceCamada, tipo: 'nevoa', nome: 'Névoa' };

          const canto = detectarResizeHandle(
            mouseX, mouseY,
            itemComInfo.posicaoTela.x, itemComInfo.posicaoTela.y,
            itemComInfo.tamanhoTela.larguraTela, itemComInfo.tamanhoTela.alturaTela,
            uiState.zoom,
            0
          );

          if (canto) {
            iniciarRedimensionamento(itemClicado, indiceCamada, canto, {
              x: mouseX - itemComInfo.posicaoTela.x,
              y: mouseY - itemComInfo.posicaoTela.y
            });
            event.preventDefault();
            return;
          }

          uiDispatch({ type: 'SELECT_CAMADA', payload: indiceCamada });
          uiDispatch({
            type: 'START_DRAG',
            payload: {
              tipo: 'nevoa',
              item: itemClicado,
              indice: indiceCamada,
              offset: {
                offsetX: mouseX - itemComInfo.posicaoTela.x,
                offsetY: mouseY - itemComInfo.posicaoTela.y,
                telaX: itemComInfo.posicaoTela.x,
                telaY: itemComInfo.posicaoTela.y,
                mouseX, mouseY
              }
            }
          });
          isDraggingRef.current = true;
          dragInProgressRef.current = true;
          event.preventDefault();
          return;
        }
      }

      if (uiState.tokensSelecionados.length > 1) {
        const tokensSelecionadosInfo = uiState.tokensSelecionados
          .map((indice: number) => tokensComInfo[indice])
          .filter((token: TokenComInfo) => token && !token.bloqueado);

        const anyBlocked = uiState.tokensSelecionados.some((indice: number) => {
          const token = tokensState[indice];
          return token && isTokenBlocked(token.id, token, uiState.tokensBloqueados, isMaster, fov);
        });

        if (anyBlocked) {
          uiDispatch({ type: 'SET_FEEDBACK', payload: { message: 'Grupo contém token bloqueado', type: 'warning' } });
          event.preventDefault();
          return;
        }

        if (tokensSelecionadosInfo.length > 0) {
          const boundingBoxTela = calcularBoundingBoxTela(tokensSelecionadosInfo);
          if (boundingBoxTela) {
            const tokenClicadoDoGrupo = tokensSelecionadosInfo.find((token: TokenComInfo) =>
              mouseX >= token.posicaoTela.x && mouseX <= token.posicaoTela.x + token.tamanhoTela.larguraTela &&
              mouseY >= token.posicaoTela.y && mouseY <= token.posicaoTela.y + token.tamanhoTela.alturaTela
            );

            if (tokenClicadoDoGrupo) {
              const primeiroTokenGrupo = tokensSelecionadosInfo[0];
              iniciarArrastoToken(
                { token: primeiroTokenGrupo, indice: primeiroTokenGrupo.indice, telaX: primeiroTokenGrupo.posicaoTela.x, telaY: primeiroTokenGrupo.posicaoTela.y, isGroupDrag: true },
                mouseX - primeiroTokenGrupo.posicaoTela.x,
                mouseY - primeiroTokenGrupo.posicaoTela.y
              );

              if (isMaster && iniciarCapturaArrasto) {
                iniciarCapturaArrasto();
              }
              event.preventDefault();
              return;
            }

            const padding = 16;
            const areaBorda = {
              x: boundingBoxTela.x - padding,
              y: boundingBoxTela.y - padding,
              width: boundingBoxTela.largura + (padding * 2),
              height: boundingBoxTela.altura + (padding * 2),
            };
            const mouseNaBorda = mouseX >= areaBorda.x && mouseX <= areaBorda.x + areaBorda.width && mouseY >= areaBorda.y && mouseY <= areaBorda.y + areaBorda.height;

            if (mouseNaBorda) {
              const boundingBoxMundo = calcularBoundingBoxMundo(tokensSelecionadosInfo);
              if (boundingBoxMundo) {
                iniciarRedimensionamento(
                  tokensSelecionadosInfo[0],
                  tokensSelecionadosInfo[0].indice,
                  'se',
                  { x: mouseX - boundingBoxTela.x, y: mouseY - boundingBoxTela.y },
                  true,
                  boundingBoxMundo
                );
                event.preventDefault();
                return;
              }
            }
          }
        }
      }

      if (uiState.tokenSelecionado !== null) {
        const token = tokensState[uiState.tokenSelecionado];
        if (token && !isTokenBlocked(token.id, token, uiState.tokensBloqueados, isMaster, fov)) {
          const posicao = getTokenScreenPos(token, uiState.zoom, uiState.position);
          const dimensoes = getTokenScreenSize(token, uiState.zoom);
          const tokenRotacao = tokensComInfo[uiState.tokenSelecionado]?.rotacao || 0;
          const canto = detectarResizeHandle(mouseX, mouseY, posicao.x, posicao.y, dimensoes.largura, dimensoes.altura, uiState.zoom, tokenRotacao);
          if (canto) {
            iniciarRedimensionamento(token, uiState.tokenSelecionado, canto, { x: mouseX - posicao.x, y: mouseY - posicao.y });
            event.preventDefault();
            return;
          }
        }
      }

      if (uiState.camadaSelecionada !== null) {
        const camadaInfo = camadasComInfo[uiState.camadaSelecionada];
        if (camadaInfo && !camadaInfo.bloqueado) {
          const canto = detectarResizeHandle(
            mouseX, mouseY,
            camadaInfo.posicaoTela.x, camadaInfo.posicaoTela.y,
            camadaInfo.tamanhoTela.larguraTela, camadaInfo.tamanhoTela.alturaTela,
            uiState.zoom,
            0
          );
          if (canto) {
            const camadaOriginal = fov.camadasNevoa[uiState.camadaSelecionada];
            iniciarRedimensionamento(
              { ...camadaOriginal, indice: uiState.camadaSelecionada, tipo: "nevoa", nome: "Névoa" },
              uiState.camadaSelecionada,
              canto,
              {
                x: mouseX - camadaInfo.posicaoTela.x,
                y: mouseY - camadaInfo.posicaoTela.y
              }
            );
            event.preventDefault();
            return;
          }
        }
      }
      uiDispatch({
        type: 'SET_MOUSE_DOWN_INFO',
        payload: { mouseX, mouseY, timestamp: Date.now(), isLeftClick: true, isBlankArea: true }
      });
      event.preventDefault();
    }
  }, [uiState, tokensState, tokensComInfo, camadasComInfo, containerRef, converterMouseParaMundo, verificarSeMouseSobreToken,
    fov, uiDispatch, iniciarRedimensionamento, iniciarArrastoToken, emitirSelecao, dragInProgressRef, resizeInProgressRef,
    trazerTokenParaFrente, teveMovimentoRef, dragStartRef, isRightClickDragRef, isDraggingRef, isMaster, iniciarCapturaArrasto]);

  const handleMouseMove = useCallback((event: React.MouseEvent<HTMLDivElement>) => {
    const __w: any = window as any;
    __w.__mm = __w.__mm || { ev: 0, n: 0, pat: 0, set: 0, patMax: 0, setMax: 0, ult: performance.now() };
    __w.__mm.ev++;
    if (rafRef.current) cancelAnimationFrame(rafRef.current);

    rafRef.current = requestAnimationFrame(() => {
      const container = containerRef.current;
      if (!container) return;

      const rect = container.getBoundingClientRect();
      const mouseX = event.clientX - rect.left;
      const mouseY = event.clientY - rect.top;

      if (uiState.ignoreMouseMove) return;

      if (fov.modoDesenho && fov.desenhando) {
        fov.atualizarDesenho(mouseX, mouseY);
        event.preventDefault();
        return;
      }

      if (uiState.mouseDownInfo?.isBlankArea && !uiState.ui.isSelectingArea && !uiState.ui.isDragging) {
        uiDispatch({ type: 'START_AREA_SELECTION', payload: { x: uiState.mouseDownInfo.mouseX, y: uiState.mouseDownInfo.mouseY } });
      }

      if (uiState.ui.isClickingToken && uiState.mouseDownInfo && uiState.mouseDownInfo.isBlocked && !uiState.ui.isDragging && !uiState.ui.isSelectingArea) {
        const dx = mouseX - uiState.mouseDownInfo.mouseX;
        const dy = mouseY - uiState.mouseDownInfo.mouseY;
        const distancia = Math.sqrt(dx * dx + dy * dy);
        if (distancia > MOVE_THRESHOLD) {
          uiDispatch({ type: 'SET_UI_STATE', payload: { isDragging: true } });
          dragStartRef.current = { x: event.clientX - uiState.position.x, y: event.clientY - uiState.position.y };
          isRightClickDragRef.current = true;
          uiDispatch({ type: 'SET_UI_STATE', payload: { isClickingToken: false } });
          uiDispatch({ type: 'SET_MOUSE_DOWN_INFO', payload: null });
        }
      }

      if (uiState.ui.isSelectingArea) {
        uiDispatch({ type: 'UPDATE_AREA_SELECTION', payload: { x: mouseX, y: mouseY } });
        const tokensNaArea: number[] = [];
        for (let i = 0; i < tokensComInfo.length; i++) {
          const token = tokensComInfo[i];
          const escondidoNevoa = !isMaster && fov?.estaCoberto && fov.estaCoberto(token.x, token.y);
          if (!token.bloqueado && !escondidoNevoa && tokenEstaNaAreaSelecao(token, uiState.areaSelecao)) {
            tokensNaArea.push(i);
          }
        }
        uiDispatch({ type: 'SELECT_MULTIPLE_TOKENS', payload: tokensNaArea });
        event.preventDefault();
        return;
      }

      const s = uiStateRef?.current ?? uiState;

      if (uiState.tokenSendoArrastado || uiState.camadaSendoArrastada) {
        const isNevoa = !!uiState.camadaSendoArrastada;
        const itemInfo = isNevoa ? uiState.camadaSendoArrastada : uiState.tokenSendoArrastado;

        if (isNevoa && !isMaster) {
          event.preventDefault();
          return;
        }

        if (!dragStartEmitidoRef.current && !isNevoa) {
          dragStartEmitidoRef.current = true;
        }

        teveMovimentoRef.current = true;

        if (!movimentoIniciadoRef.current && !isNevoa) {
          movimentoIniciadoRef.current = true;
          if (emitirDragStart && itemInfo.token?.id) {
            emitirDragStart(itemInfo.token.id);
          }
        }

        const arrayAtual = isNevoa ? fov.camadasNevoa : (dragPreviewRef?.current ?? tokensState);
        const __a = performance.now();
        const novosTokens = processarArrastoToken(
          mouseX, mouseY, itemInfo, uiState.offsetArrasto, arrayAtual,
          s.zoom, s.position, itemInfo.isGroupDrag || false,
          itemInfo.isGroupDrag ? uiState.tokensSelecionados : []
        );
        const __b = performance.now();

        if (isNevoa && fov.setCamadasNevoa) {
          fov.setCamadasNevoa(novosTokens);
        } else if (!isNevoa && setStateDirect) {
          if (dragPreviewRef && agendarRender) { dragPreviewRef.current = novosTokens; agendarRender(); } else { setStateDirect(novosTokens); }
        }
        const __c = performance.now();
        {
          const __w: any = window as any;
          const m = __w.__mm;
          if (m) {
            m.n++; m.pat += __b - __a; m.set += __c - __b;
            m.patMax = Math.max(m.patMax, __b - __a);
            m.setMax = Math.max(m.setMax, __c - __b);
            if (performance.now() - m.ult > 2000) {
              console.log('[PERF mouse] eventos/s=' + (m.ev / 2).toFixed(0) + ' rAFs/s=' + (m.n / 2).toFixed(0) +
                ' processar(med/max)=' + (m.pat / m.n).toFixed(2) + '/' + m.patMax.toFixed(1) + 'ms' +
                ' setState(med/max)=' + (m.set / m.n).toFixed(2) + '/' + m.setMax.toFixed(1) + 'ms');
              __w.__mm = { ev: 0, n: 0, pat: 0, set: 0, patMax: 0, setMax: 0, ult: performance.now() };
            }
          }
        }

        if (!isNevoa) {
          if (podeEmitir(ultimoEmitRef, THROTTLE_MS) && emitirTokenMoved) {
            if (itemInfo.isGroupDrag && uiState.tokensSelecionados.length > 1) {
              const posicoes: { id: string; x: number; y: number }[] = [];
              uiState.tokensSelecionados.forEach((idx: number) => {
                const token = novosTokens[idx];
                if (token) {
                  posicoes.push({ id: token.id, x: token.x, y: token.y });
                }
              });
              if (posicoes.length > 0 && socket?.connected) {
                socket.emit('tabletop:tokensMoved', { tabletopId, tokens: posicoes, userId: socket.id });
              }
            } else {
              const tokenMovido = novosTokens[itemInfo.indice];
              if (tokenMovido && (tokenMovido.x !== itemInfo.token?.x || tokenMovido.y !== itemInfo.token?.y)) {
                emitirTokenMoved(tokenMovido.id, { x: tokenMovido.x, y: tokenMovido.y });
              }
            }
          }
        } else {
          const camadaMovida = novosTokens[itemInfo.indice];
          if (camadaMovida && (camadaMovida.x !== itemInfo.camada?.x || camadaMovida.y !== itemInfo.camada?.y)) {
            if (podeEmitir(ultimoEmitCamadaRef, THROTTLE_MS)) {
              if (socket?.connected) {
                socket.emit('tabletop:nevoaMoved', {
                  tabletopId,
                  id: camadaMovida.id,
                  x: camadaMovida.x,
                  y: camadaMovida.y
                });
              }
            }
          }
        }

        event.preventDefault();
        return;
      }

      if ((uiState.tokenRedimensionando || uiState.camadaRedimensionando) && uiState.modoRedimensionamento) {
        const isNevoa = !!uiState.camadaRedimensionando;
        const itemInfo = isNevoa ? uiState.camadaRedimensionando : uiState.tokenRedimensionando;
        const indicesGrupo = itemInfo.isGroupResize ? uiState.tokensSelecionados : [];

        if (isNevoa && !isMaster) {
          event.preventDefault();
          return;
        }

        if (itemInfo.isGroupResize && indicesGrupo.length > 0) {
          const anyBlocked = indicesGrupo.some((indice: number) => {
            const token = tokensState[indice];
            return token && isTokenBlocked(token.id, token, uiState.tokensBloqueados, isMaster, fov);
          });
          if (anyBlocked) {
            uiDispatch({ type: 'SET_FEEDBACK', payload: { message: 'Grupo contém token bloqueado', type: 'warning' } });
            event.preventDefault();
            return;
          }
        }

        if (!movimentoIniciadoRef.current && !isNevoa) {
          movimentoIniciadoRef.current = true;
          if (emitirDragStart && itemInfo.token?.id) {
            emitirDragStart(itemInfo.token.id);
          }
        }

        const arrayAtual = isNevoa ? fov.camadasNevoa : tokensState;
        const tokenRotacao = !isNevoa ? (tokensComInfo[itemInfo.indice]?.rotacao || 0) : 0;
        const novosTokens = processarRedimensionamento(
          mouseX, mouseY, itemInfo, uiState.modoRedimensionamento,
          uiState.tamanhoInicialRedimensionamento, uiState.boundingBoxGrupo,
          arrayAtual, s.zoom, s.position,
          itemInfo.isGroupResize || false, indicesGrupo, tokenRotacao
        );

        if (!resizeInProgressRef.current) {
          resizeInProgressRef.current = true;
        }

        if (isNevoa && fov.setCamadasNevoa) {
          fov.setCamadasNevoa(novosTokens);
        } else if (!isNevoa && setStateDirect) {
          setStateDirect(novosTokens);
        }

        if (isNevoa) {
          const camadaRedimensionada = novosTokens[itemInfo.indice];
          if (camadaRedimensionada && socket?.connected && isMaster) {
            if (podeEmitir(ultimoEmitCamadaRef, THROTTLE_MS)) {
              socket.emit('tabletop:nevoaUpdated', {
                tabletopId,
                id: camadaRedimensionada.id,
                escala: camadaRedimensionada.escala,
                x: camadaRedimensionada.x,
                y: camadaRedimensionada.y,
                larguraOriginal: camadaRedimensionada.larguraOriginal,
                alturaOriginal: camadaRedimensionada.alturaOriginal
              });
            }
          }
        }
        event.preventDefault();
        return;
      }

      if (uiState.ui.isDragging) {
        teveMovimentoRef.current = true;
        const constrained = restringirPosicao(event.clientX - dragStartRef.current.x, event.clientY - dragStartRef.current.y);
        uiDispatch({ type: 'SET_POSITION', payload: constrained });
        event.preventDefault();
        return;
      }
    });
  }, [uiState, tokensState, tokensComInfo, tokenEstaNaAreaSelecao, restringirPosicao,
    processarArrastoToken, processarRedimensionamento, setStateDirect, socket, tabletopId, uiDispatch, fov, emitirDragStart,
    teveMovimentoRef, dragStartRef, isRightClickDragRef, rafRef, containerRef, emitirTokenMoved, isMaster, podeEmitir, uiStateRef]);

  const handleMouseUp = useCallback((event: React.MouseEvent<HTMLDivElement>) => {
    const container = containerRef.current;
    if (!container) return;

    if (fov.modoDesenho && fov.desenhando) {
      fov.finalizarDesenho();
    }

    if (event.button === 2) {
      if (uiState.mouseDownInfo && uiState.ui.isClickingToken && !teveMovimentoRef.current) {
        const tokenSobre = uiState.mouseDownInfo.token;
        const tokenIndice = tokenSobre.indice;
        const jaEstaNoGrupo = uiState.tokensSelecionados.includes(tokenIndice);
        const grupoSelecionado = uiState.tokensSelecionados.length > 1 && jaEstaNoGrupo;

        if (!grupoSelecionado) {
          uiDispatch({ type: 'SELECT_TOKEN', payload: tokenIndice });
        }

        uiDispatch({
          type: 'OPEN_CONTEXT_MENU',
          payload: {
            aberto: true,
            x: event.clientX,
            y: event.clientY,
            tokenIndice: tokenIndice,
            tokenId: tokenSobre.token.id,
            token: tokenSobre.token,
            grupoSelecionado: grupoSelecionado ? uiState.tokensSelecionados : [],
          }
        });
      }

      if (uiState.mouseDownInfo?.isFogClick && !teveMovimentoRef.current) {
        const camada = uiState.mouseDownInfo.camada;
        uiDispatch({
          type: 'OPEN_CONTEXT_MENU',
          payload: {
            aberto: true,
            x: event.clientX,
            y: event.clientY,
            tipo: 'nevoa',
            camadaId: camada.id,
            camada
          }
        });
        uiDispatch({ type: 'SET_UI_STATE', payload: { isDragging: false } });
      }

      isRightClickDragRef.current = false;
    }

    if (event.button === 0) {
      if (uiState.mouseDownInfo?.isBlankArea && !uiState.ui.isSelectingArea) {
        uiDispatch({ type: 'SELECT_TOKEN', payload: null });
        uiDispatch({ type: 'SELECT_CAMADA', payload: null });
      }

      if (uiState.ui.isSelectingArea) {
        uiDispatch({ type: 'END_AREA_SELECTION' });
        if (uiState.tokensSelecionados.length === 0) {
          uiDispatch({ type: 'SELECT_TOKEN', payload: null });
        }
      }

      if (isDraggingRef.current || dragInProgressRef.current) {
        if (teveMovimentoRef.current) {
          finalizarArrasto();
          if (uiState.camadaSendoArrastada && isMaster) {
            const camadaId = uiState.camadaSendoArrastada.camada.id;
            const camadaData = fov.camadasNevoa.find((c: CamadaNevoa) => c.id === camadaId);
            if (camadaData) {
              fov.atualizarPosicaoCamada(camadaId, camadaData.x, camadaData.y);
            }
          }
        }
        isDraggingRef.current = false;
      }

      if (resizeInProgressRef.current || uiState.tokenRedimensionando || uiState.camadaRedimensionando) {
        if (uiState.tokenRedimensionando) {
          const tokenId = uiState.tokenRedimensionando.token.id;
          const tokenData = tokensState.find((t: Token) => t.id === tokenId);
          if (tokenData && salvarToken) {
            salvarToken(tokenId, {
              escala: tokenData.escala,
              x: tokenData.x,
              y: tokenData.y,
            });
          }
        }
        if (uiState.camadaRedimensionando && isMaster) {
          const camadaId = uiState.camadaRedimensionando.camada.id;
          const camadaData = fov.camadasNevoa.find((c: CamadaNevoa) => c.id === camadaId);
          if (camadaData) {
            fov.atualizarEscalaCamada(camadaId, camadaData.escala);
          }
        }

        if (uiState.tokenRedimensionando && isMaster && finalizarCapturaArrasto) {
          finalizarCapturaArrasto();
        }

        resizeInProgressRef.current = false;
        if (resizeStartStateRef.current) {
          resizeStartStateRef.current = null;
        }
      }
    }

    dragStartEmitidoRef.current = false;
    movimentoIniciadoRef.current = false;

    if (uiState.tokenRedimensionando || uiState.camadaRedimensionando) {
      uiDispatch({ type: 'STOP_RESIZE' });
    }
    if (uiState.ui.isDragging) {
      uiDispatch({ type: 'SET_UI_STATE', payload: { isDragging: false } });
    }
    if (uiState.tokenSendoArrastado || uiState.camadaSendoArrastada) {
      uiDispatch({ type: 'STOP_DRAG' });
    }

    uiDispatch({ type: 'SET_MOUSE_DOWN_INFO', payload: null });
    uiDispatch({ type: 'SET_UI_STATE', payload: { isClickingToken: false } });

    dragInProgressRef.current = false;
    resizeInProgressRef.current = false;
    teveMovimentoRef.current = false;
    if (dragPreviewRef?.current) { const sobra = dragPreviewRef.current; dragPreviewRef.current = null; setStateDirect(sobra); }
  }, [uiState, tokensState, finalizarArrasto, uiDispatch, fov, isDraggingRef, dragInProgressRef,
    resizeInProgressRef, teveMovimentoRef, salvarToken, resizeStartStateRef, isMaster, dragPreviewRef, setStateDirect]);

  return { handleMouseDown, handleMouseMove, handleMouseUp };
}