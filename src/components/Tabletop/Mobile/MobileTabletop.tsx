import { useCallback, useRef } from "react";
import {
  getTokenScreenPos,
  getTokenScreenSize,
  detectarResizeHandle,
  isTokenBlocked,
  calcularBoundingBoxTela,
  calcularBoundingBoxMundo,
} from '../UtilitariosToken';
import { screenToWorld } from '../ConstantesMesa';

const MOVE_THRESHOLD = 5;
const THROTTLE_MS = 50;
const LONG_PRESS_DURATION = 500;

// Tipos temporários (substituir quando os tipos reais estiverem disponíveis)
type Token = any;
type CamadaNevoa = any;
type EstadoUI = any;
type TokenComInfo = any;
type CamadaComInfo = any;

interface MobileTabletopProps {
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
  restringirPosicao: (x: number, y: number, zoom?: number) => { x: number; y: number };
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

interface TouchStartInfo {
  startX: number;
  startY: number;
  clientStartX: number;
  clientStartY: number;
  token: any;
  isPan: boolean;
  isDragStarted: boolean;
  hasMoved: boolean;
  longPressFired?: boolean;
  isResize?: boolean;
  canto?: string;
  isGroupResize?: boolean;
  boundingBoxGrupo?: any;
  offsetGrupo?: { x: number; y: number };
}

export function useMobileTabletop({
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
  finalizarCapturaArrasto
}: MobileTabletopProps) {
  const touchStartRef = useRef<TouchStartInfo | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const initialPinchDistance = useRef<number>(0);
  const initialZoom = useRef<number>(1);
  const initialPinchCenter = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const initialPosition = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const ultimoEmitRef = useRef<number>(0);
  const ultimoEmitCamadaRef = useRef<number>(0);
  const dragStartEmitidoRef = useRef<boolean>(false);
  const movimentoIniciadoRef = useRef<boolean>(false);
  const currentTouchId = useRef<number | null>(null);

  // Utilitário de throttle para reutilizar
  const podeEmitir = useCallback((ultimoRef: React.MutableRefObject<number>, throttleMs: number): boolean => {
    const agora = Date.now();
    if (agora - ultimoRef.current >= throttleMs) {
      ultimoRef.current = agora;
      return true;
    }
    return false;
  }, []);

  const iniciarRedimensionamento = useCallback((
    token: Token,
    indice: number,
    canto: string,
    offset: { x: number; y: number },
    isGroupResize: boolean = false,
    boundingBoxGrupo: any = null
  ) => {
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
          // Avisa os outros jogadores IMEDIATAMENTE (sem esperar a API)
          if (emitirTokenMoved) emitirTokenMoved(tokenId, { x: tokenData.x, y: tokenData.y });

          // Salva no banco em background (o salvarToken já envia o DragEnd depois)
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

        if (isMaster && finalizarCapturaArrasto) {
          finalizarCapturaArrasto();
        }
      }

      dragInProgressRef.current = false;
      teveMovimentoRef.current = false;
    }
  }, [uiState, tokensState, emitirDragEnd, salvarToken, uiDispatch, teveMovimentoRef, dragInProgressRef, isMaster, finalizarCapturaArrasto, dragPreviewRef, setStateDirect, emitirTokenMoved]);

  const getTouchDistance = (touches: React.TouchList): number => {
    if (!touches || touches.length < 2) return 0;
    const dx = touches[0].clientX - touches[1].clientX;
    const dy = touches[0].clientY - touches[1].clientY;
    return Math.sqrt(dx * dx + dy * dy);
  };

  const getRelativeTouch = (touch: React.Touch): { x: number; y: number } => {
    const rect = containerRef.current!.getBoundingClientRect();
    return {
      x: touch.clientX - rect.left,
      y: touch.clientY - rect.top
    };
  };

  const handleTouchStart = useCallback((event: React.TouchEvent<HTMLDivElement>) => {
    if (!event.touches || event.touches.length === 0) return;
    event.preventDefault();

    const container = containerRef.current;
    if (!container) return;

    const touches = event.touches;

    if (touches.length === 2) {
      const pinchDistance = getTouchDistance(touches);
      if (pinchDistance < 10) return;
      const s = uiStateRef?.current ?? uiState;
      initialPinchDistance.current = pinchDistance;
      initialZoom.current = s.zoom;

      const touch1 = touches[0];
      const touch2 = touches[1];
      const rect = container.getBoundingClientRect();

      const touch1X = touch1.clientX - rect.left;
      const touch1Y = touch1.clientY - rect.top;
      const touch2X = touch2.clientX - rect.left;
      const touch2Y = touch2.clientY - rect.top;

      initialPinchCenter.current = {
        x: (touch1X + touch2X) / 2,
        y: (touch1Y + touch2Y) / 2
      };

      initialPosition.current = { ...s.position };

      if (longPressTimerRef.current) {
        clearTimeout(longPressTimerRef.current);
        longPressTimerRef.current = null;
      }

      touchStartRef.current = null;
      if (dragInProgressRef.current && teveMovimentoRef.current) {
        finalizarArrasto();
      } else if (isMaster && finalizarCapturaArrasto) {
        finalizarCapturaArrasto();
      }
      uiDispatch({ type: 'RESET_GESTO' });
      isDraggingRef.current = false;
      dragInProgressRef.current = false;
      resizeInProgressRef.current = false;
      teveMovimentoRef.current = false;
      isRightClickDragRef.current = false;
      movimentoIniciadoRef.current = false;
      return;
    }

    if (touches.length !== 1) return;

    const touch = touches[0];
    const relative = getRelativeTouch(touch);
    const mouseX = relative.x;
    const mouseY = relative.y;
    currentTouchId.current = touch.identifier;

    // Resize de grupo (igual ao mouse): o grupo age como um "grande token".
    // O toque na bolinha da caixa do grupo tem prioridade sobre o token embaixo.
    let grupoResize: { token: any; canto: string; boundingBoxMundo: any; offset: { x: number; y: number } } | null = null;
    if (uiState.tokensSelecionados.length > 1) {
      const infosGrupo = uiState.tokensSelecionados
        .map((indice: number) => tokensComInfo[indice])
        .filter((t: any) => t && !t.bloqueado);
      const algumBloqueado = uiState.tokensSelecionados.some((indice: number) => {
        const t = tokensState[indice];
        return t && isTokenBlocked(t.id, t, uiState.tokensBloqueados, isMaster, fov);
      });
      if (!algumBloqueado && infosGrupo.length > 0) {
        const bbTela = calcularBoundingBoxTela(infosGrupo);
        if (bbTela) {
          const cantoGrupo = detectarResizeHandle(
            mouseX, mouseY,
            bbTela.x, bbTela.y,
            bbTela.largura, bbTela.altura,
            uiState.zoom, 0
          );
          if (cantoGrupo) {
            const bbMundo = calcularBoundingBoxMundo(infosGrupo);
            if (bbMundo) {
              const primeiro = infosGrupo[0];
              grupoResize = {
                token: {
                  token: tokensState[primeiro.indice],
                  indice: primeiro.indice,
                  telaX: bbTela.x,
                  telaY: bbTela.y,
                  larguraTela: bbTela.largura,
                  alturaTela: bbTela.altura,
                },
                canto: cantoGrupo.toLowerCase(),
                boundingBoxMundo: bbMundo,
                offset: { x: mouseX - bbTela.x, y: mouseY - bbTela.y },
              };
            }
          }
        }
      }
    }

    // Jogador: ponto coberto pela névoa não pega token (igual ao mouse).
    let pontoNaNevoa = false;
    if (!isMaster && fov?.estaCoberto) {
      const mundo = converterMouseParaMundo(mouseX, mouseY);
      pontoNaNevoa = fov.estaCoberto(mundo.x, mundo.y);
    }
    const tokenSobre = (pontoNaNevoa || grupoResize) ? null : verificarSeMouseSobreToken(mouseX, mouseY, 'esquerdo');

    if (tokenSobre) {
      if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = window.setTimeout(() => {
        const tokenBloqueado = isTokenBlocked(tokenSobre.token.id, tokenSobre.token, uiState.tokensBloqueados, isMaster, fov);
        if (!tokenBloqueado) {
          uiDispatch({
            type: 'OPEN_CONTEXT_MENU',
            payload: {
              aberto: true,
              x: touch.clientX,
              y: touch.clientY,
              tokenIndice: tokenSobre.indice,
              tokenId: tokenSobre.token.id,
              token: tokenSobre.token
            }
          });
        }
        if (touchStartRef.current) {
          touchStartRef.current.longPressFired = true;
        }
        longPressTimerRef.current = null;
      }, LONG_PRESS_DURATION);
    }

    touchStartRef.current = {
      startX: mouseX,
      startY: mouseY,
      clientStartX: touch.clientX,
      clientStartY: touch.clientY,
      token: tokenSobre,
      isPan: !tokenSobre,
      isDragStarted: false,
      hasMoved: false,
      longPressFired: false
    };

    if (grupoResize) {
      touchStartRef.current.token = grupoResize.token;
      touchStartRef.current.isPan = false;
      touchStartRef.current.isResize = true;
      touchStartRef.current.canto = grupoResize.canto;
      touchStartRef.current.isGroupResize = true;
      touchStartRef.current.boundingBoxGrupo = grupoResize.boundingBoxMundo;
      touchStartRef.current.offsetGrupo = grupoResize.offset;
    }

    if (tokenSobre) {
      const posicao = {
        x: tokenSobre.telaX || tokenSobre.posicaoTela?.x,
        y: tokenSobre.telaY || tokenSobre.posicaoTela?.y
      };
      const dimensoes = {
        largura: tokenSobre.larguraTela || tokenSobre.tamanhoTela?.larguraTela,
        altura: tokenSobre.alturaTela || tokenSobre.tamanhoTela?.alturaTela
      };
      const tokenRotacao = tokenSobre.rotacao || 0;
      const canto = detectarResizeHandle(mouseX, mouseY, posicao.x, posicao.y, dimensoes.largura, dimensoes.altura, uiState.zoom, tokenRotacao);
      if (canto) {
        touchStartRef.current.isResize = true;
        touchStartRef.current.canto = canto;
        touchStartRef.current.token = tokenSobre;
      }
    }

    if (!touchStartRef.current?.isResize && uiState.tokenSelecionado !== null) {
      const tokenSelInfo = tokensComInfo[uiState.tokenSelecionado];
      if (tokenSelInfo && !isTokenBlocked(tokenSelInfo.id, tokenSelInfo, uiState.tokensBloqueados, isMaster, fov)) {
        const posicao = {
          x: tokenSelInfo.posicaoTela?.x,
          y: tokenSelInfo.posicaoTela?.y
        };
        const dimensoes = {
          largura: tokenSelInfo.tamanhoTela?.larguraTela,
          altura: tokenSelInfo.tamanhoTela?.alturaTela
        };
        const tokenRotacao = tokenSelInfo.rotacao || 0;
        const canto = detectarResizeHandle(mouseX, mouseY, posicao.x, posicao.y, dimensoes.largura, dimensoes.altura, uiState.zoom, tokenRotacao);
        if (canto) {
          touchStartRef.current.isResize = true;
          touchStartRef.current.canto = canto;
          touchStartRef.current.token = {
            token: tokensState[uiState.tokenSelecionado],
            indice: uiState.tokenSelecionado,
            telaX: posicao.x,
            telaY: posicao.y,
            larguraTela: dimensoes.largura,
            alturaTela: dimensoes.altura,
          };
          touchStartRef.current.isPan = false;
        }
      }
    }
  }, [uiState, verificarSeMouseSobreToken, converterMouseParaMundo, uiDispatch, tokensComInfo, containerRef, uiStateRef, tokensState, isMaster, fov, finalizarArrasto, finalizarCapturaArrasto, dragInProgressRef, teveMovimentoRef]);

  const handleTouchMove = useCallback((event: React.TouchEvent<HTMLDivElement>) => {
    if (!event.touches || event.touches.length === 0) return;
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      const container = containerRef.current;
      if (!container) return;

      const touches = event.touches;

      if (touches.length === 2 && initialPinchDistance.current > 0) {
        const currentDistance = getTouchDistance(touches);
        const scale = currentDistance / initialPinchDistance.current;
        const newZoom = Math.min(3, Math.max(0.1, initialZoom.current * scale));

        const touch1 = touches[0];
        const touch2 = touches[1];
        const rect = container.getBoundingClientRect();
        const touch1X = touch1.clientX - rect.left;
        const touch1Y = touch1.clientY - rect.top;
        const touch2X = touch2.clientX - rect.left;
        const touch2Y = touch2.clientY - rect.top;
        const currentCenterX = (touch1X + touch2X) / 2;
        const currentCenterY = (touch1Y + touch2Y) / 2;

        const zoomRatio = initialZoom.current > 0.01 ? newZoom / initialZoom.current : 1;
        const newPosition = {
          x: currentCenterX - (currentCenterX - initialPosition.current.x) * zoomRatio,
          y: currentCenterY - (currentCenterY - initialPosition.current.y) * zoomRatio
        };

        const constrainedPosition = restringirPosicao(newPosition.x, newPosition.y, newZoom);

        uiDispatch({
          type: 'SET_ZOOM_AND_POSITION',
          payload: {
            zoom: newZoom,
            position: constrainedPosition
          }
        });

        event.preventDefault();
        return;
      }

      if (touches.length !== 1) return;

      const touch = touches[0];
      if (touch.identifier !== currentTouchId.current && currentTouchId.current !== null) return;

      const relative = getRelativeTouch(touch);
      const mouseX = relative.x;
      const mouseY = relative.y;

      if (!touchStartRef.current) return;

      if (touchStartRef.current.longPressFired) {
        event.preventDefault();
        return;
      }

      const s = uiStateRef?.current ?? uiState;

      const dx = mouseX - touchStartRef.current.startX;
      const dy = mouseY - touchStartRef.current.startY;
      const distancia = Math.sqrt(dx * dx + dy * dy);

      if (distancia > MOVE_THRESHOLD && !touchStartRef.current.isDragStarted) {
        if (longPressTimerRef.current) {
          clearTimeout(longPressTimerRef.current);
          longPressTimerRef.current = null;
        }
        touchStartRef.current.hasMoved = true;
        touchStartRef.current.isDragStarted = true;

        const tokenSobre = touchStartRef.current.token;
        if (tokenSobre && !touchStartRef.current.isResize) {
          const tokenBloqueado = isTokenBlocked(tokenSobre.token.id, tokenSobre.token, uiState.tokensBloqueados, isMaster, fov);
          if (!tokenBloqueado) {
            if (trazerTokenParaFrente) trazerTokenParaFrente(tokenSobre.token.id);
            uiDispatch({ type: 'SELECT_TOKEN', payload: tokenSobre.indice });
            if (emitirSelecao) emitirSelecao(tokenSobre.token.id);
            iniciarArrastoToken(
              { token: tokenSobre.token, indice: tokenSobre.indice, telaX: tokenSobre.telaX, telaY: tokenSobre.telaY, isGroupDrag: false },
              mouseX - tokenSobre.telaX,
              mouseY - tokenSobre.telaY
            );

            if (isMaster && iniciarCapturaArrasto) {
              iniciarCapturaArrasto();
            }
          } else {
            uiDispatch({ type: 'SET_UI_STATE', payload: { isDragging: true } });
            dragStartRef.current = { x: touch.clientX - s.position.x, y: touch.clientY - s.position.y };
            isRightClickDragRef.current = true;
          }
        } else if (tokenSobre && touchStartRef.current.isResize) {
          if (touchStartRef.current.isGroupResize) {
            // Grupo = "grande token": mesmo início de gesto do mouse.
            iniciarRedimensionamento(
              tokenSobre.token,
              tokenSobre.indice,
              touchStartRef.current.canto!,
              touchStartRef.current.offsetGrupo ?? { x: 0, y: 0 },
              true,
              touchStartRef.current.boundingBoxGrupo
            );
          } else {
            const tokenBloqueado = isTokenBlocked(tokenSobre.token.id, tokenSobre.token, uiState.tokensBloqueados, isMaster, fov);
            if (!tokenBloqueado) {
              iniciarRedimensionamento(tokenSobre.token, tokenSobre.indice, touchStartRef.current.canto!, {
                x: mouseX - tokenSobre.telaX,
                y: mouseY - tokenSobre.telaY
              });
            }
          }
        } else {
          uiDispatch({ type: 'SET_UI_STATE', payload: { isDragging: true } });
          dragStartRef.current = { x: touch.clientX - s.position.x, y: touch.clientY - s.position.y };
          isRightClickDragRef.current = true;
        }
      }

      if (touchStartRef.current.isDragStarted) {
        if (uiState.tokenSendoArrastado || uiState.camadaSendoArrastada) {
          const isNevoa = !!uiState.camadaSendoArrastada;
          const itemInfo = isNevoa ? uiState.camadaSendoArrastada : uiState.tokenSendoArrastado;
          if (itemInfo) {
            teveMovimentoRef.current = true;

            if (!movimentoIniciadoRef.current && !isNevoa) {
              movimentoIniciadoRef.current = true;
              if (emitirDragStart && itemInfo.token?.id) {
                emitirDragStart(itemInfo.token.id);
              }
            }

            const arrayAtual = isNevoa ? fov.camadasNevoa : (dragPreviewRef?.current ?? tokensState);
            const novosTokens = processarArrastoToken(
              mouseX, mouseY, itemInfo, uiState.offsetArrasto, arrayAtual,
              s.zoom, s.position, itemInfo.isGroupDrag || false,
              itemInfo.isGroupDrag ? uiState.tokensSelecionados : []
            );
            if (isNevoa && fov.setCamadasNevoa) {
              fov.setCamadasNevoa(novosTokens);
            } else if (!isNevoa && setStateDirect) {
              if (dragPreviewRef && agendarRender) { dragPreviewRef.current = novosTokens; agendarRender(); } else { setStateDirect(novosTokens); }
            }
            if (!isNevoa) {
              if (podeEmitir(ultimoEmitRef, THROTTLE_MS)) {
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
                } else if (emitirTokenMoved) {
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
          }
        } else if (uiState.ui.isDragging) {
          const constrained = restringirPosicao(touch.clientX - dragStartRef.current.x, touch.clientY - dragStartRef.current.y);
          uiDispatch({ type: 'SET_POSITION', payload: constrained });
        } else if (uiState.tokenRedimensionando || uiState.camadaRedimensionando) {
          const isNevoa = !!uiState.camadaRedimensionando;
          const itemInfo = isNevoa ? uiState.camadaRedimensionando : uiState.tokenRedimensionando;
          if (itemInfo) {
            const indicesGrupo = itemInfo.isGroupResize ? uiState.tokensSelecionados : [];
            const arrayAtual = isNevoa ? fov.camadasNevoa : tokensState;
            const tokenRotacao = !isNevoa ? (tokensComInfo[itemInfo.indice]?.rotacao || 0) : 0;
            const novosTokens = processarRedimensionamento(
              mouseX, mouseY, itemInfo, uiState.modoRedimensionamento,
              uiState.tamanhoInicialRedimensionamento, uiState.boundingBoxGrupo,
              arrayAtual, s.zoom, s.position,
              itemInfo.isGroupResize || false, indicesGrupo, tokenRotacao
            );
            if (!resizeInProgressRef.current) resizeInProgressRef.current = true;
            if (isNevoa && fov.setCamadasNevoa) {
              fov.setCamadasNevoa(novosTokens);
            } else if (!isNevoa && setStateDirect) {
              setStateDirect(novosTokens);
            }
          }
        }
        event.preventDefault();
      }
    });
  }, [uiState, tokensState, fov, processarArrastoToken, processarRedimensionamento, setStateDirect, socket, tabletopId, emitirTokenMoved, emitirDragStart, isMaster, restringirPosicao, iniciarArrastoToken, iniciarRedimensionamento, trazerTokenParaFrente, emitirSelecao, iniciarCapturaArrasto, containerRef, uiStateRef, dragStartRef, isRightClickDragRef, movimentoIniciadoRef, rafRef, resizeInProgressRef, tokensComInfo, podeEmitir, dragPreviewRef, agendarRender]);

  const handleTouchEnd = useCallback((event: React.TouchEvent<HTMLDivElement>) => {
    event.preventDefault();

    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }

    if (!touchStartRef.current) {
      initialPinchDistance.current = 0;
      if (event.touches.length === 0) {
        uiDispatch({ type: 'RESET_GESTO' });
        isDraggingRef.current = false;
        dragInProgressRef.current = false;
        resizeInProgressRef.current = false;
        teveMovimentoRef.current = false;
        isRightClickDragRef.current = false;
        movimentoIniciadoRef.current = false;
      }
      return;
    }

    if (touchStartRef.current?.longPressFired) {
      touchStartRef.current = null;
      currentTouchId.current = null;
      initialPinchDistance.current = 0;
      dragStartEmitidoRef.current = false;
      movimentoIniciadoRef.current = false;
      dragInProgressRef.current = false;
      resizeInProgressRef.current = false;
      teveMovimentoRef.current = false;
      isRightClickDragRef.current = false;
      return;
    }

    if (touchStartRef.current?.isDragStarted) {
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

      if (uiState.tokenRedimensionando) {
        const resize = uiState.tokenRedimensionando;
        // Grupo = "grande token": salva todos os tokens selecionados.
        const alvosResize: Token[] = resize.isGroupResize
          ? uiState.tokensSelecionados.map((i: number) => tokensState[i]).filter(Boolean)
          : [tokensState.find((t: Token) => t.id === resize.token.id)].filter(Boolean);
        if (salvarToken) {
          alvosResize.forEach((tokenData: Token) => {
            // Avisa IMEDIATAMENTE via socket
            if (emitirTokenMoved) {
              emitirTokenMoved(tokenData.id, { escala: tokenData.escala, x: tokenData.x, y: tokenData.y });
            }
            // Salva no banco em background
            salvarToken(tokenData.id, {
              escala: tokenData.escala,
              x: tokenData.x,
              y: tokenData.y,
            });
          });
        }
        if (isMaster && finalizarCapturaArrasto) {
          finalizarCapturaArrasto();
        }
      }

      if (uiState.tokenRedimensionando || uiState.camadaRedimensionando) {
        uiDispatch({ type: 'STOP_RESIZE' });
        resizeStartStateRef.current = null;
      }
      if (uiState.ui.isDragging) uiDispatch({ type: 'SET_UI_STATE', payload: { isDragging: false } });
      if (uiState.tokenSendoArrastado || uiState.camadaSendoArrastada) uiDispatch({ type: 'STOP_DRAG' });
    } else if (!touchStartRef.current?.hasMoved && touchStartRef.current?.token) {
      const tokenSobre = touchStartRef.current.token;
      if (tokenSobre) {
        const tokenBloqueado = isTokenBlocked(tokenSobre.token.id, tokenSobre.token, uiState.tokensBloqueados, isMaster, fov);
        if (!tokenBloqueado) {
          uiDispatch({ type: 'SELECT_TOKEN', payload: tokenSobre.indice });
          if (emitirSelecao) emitirSelecao(tokenSobre.token.id);
        }
      }
    } else if (!touchStartRef.current?.hasMoved && !touchStartRef.current?.token) {
      uiDispatch({ type: 'SELECT_TOKEN', payload: null });
      uiDispatch({ type: 'SELECT_CAMADA', payload: null });
    }

    touchStartRef.current = null;
    currentTouchId.current = null;
    initialPinchDistance.current = 0;
    initialPinchCenter.current = { x: 0, y: 0 };
    initialPosition.current = { x: 0, y: 0 };
    dragStartEmitidoRef.current = false;
    movimentoIniciadoRef.current = false;
    dragInProgressRef.current = false;
    resizeInProgressRef.current = false;
    teveMovimentoRef.current = false;
    isRightClickDragRef.current = false;

    uiDispatch({ type: 'RESET_GESTO' });
    if (dragPreviewRef?.current) { const sobra = dragPreviewRef.current; dragPreviewRef.current = null; setStateDirect(sobra); }
  }, [uiState, tokensState, fov, finalizarArrasto, isMaster, salvarToken, emitirTokenMoved, emitirSelecao, finalizarCapturaArrasto, resizeStartStateRef, resizeInProgressRef, dragInProgressRef, teveMovimentoRef, isRightClickDragRef, isDraggingRef, uiDispatch, dragPreviewRef, setStateDirect]);

  return {
    handleMouseDown: handleTouchStart,
    handleMouseMove: handleTouchMove,
    handleMouseUp: handleTouchEnd
  };
}