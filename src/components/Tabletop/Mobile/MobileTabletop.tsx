import { useCallback, useRef } from "react";
import { calcularPosicoesBolinhas } from '../useSelecaoToken';

const MOVE_THRESHOLD = 5;
const THROTTLE_MS = 8;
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

    const isTokenBloqueado = useCallback((tokenId: string, token: Token) => {
        if (uiState.tokensBloqueados[tokenId] === true) return true;
        if (!isMaster && token && fov?.estaCoberto && fov.estaCoberto(token.x, token.y)) return true;
        return false;
    }, [uiState.tokensBloqueados, isMaster, fov]);

    const verificarResizeHandle = useCallback((
        mouseX: number,
        mouseY: number,
        tokenTelaX: number,
        tokenTelaY: number,
        larguraTela: number,
        alturaTela: number,
        rotacao: number = 0
    ): string | null => {
        const zoomAtual = uiStateRef?.current?.zoom ?? uiState.zoom;
        const { posicoes, raioDetecao } = calcularPosicoesBolinhas(tokenTelaX, tokenTelaY, larguraTela, alturaTela, zoomAtual, rotacao);
        for (const bolinha of posicoes) {
            const dx = mouseX - bolinha.x;
            const dy = mouseY - bolinha.y;
            if (Math.sqrt(dx * dx + dy * dy) <= raioDetecao) return bolinha.nome;
        }
        return null;
    }, [uiState.zoom, uiStateRef]);

    const getPosicaoTela = useCallback((token: Token) => {
        const s = uiStateRef?.current ?? uiState;
        return {
            x: (token.x * s.zoom) + s.position.x,
            y: (token.y * s.zoom) + s.position.y
        };
    }, [uiState.zoom, uiState.position, uiStateRef]);

    const getDimensoesTela = useCallback((token: Token) => {
        const zoomAtual = uiStateRef?.current?.zoom ?? uiState.zoom;
        const larguraMundo = (token.larguraOriginal || 50) * (token.escala || 1);
        const alturaMundo = (token.alturaOriginal || 50) * (token.escala || 1);
        return {
            largura: larguraMundo * zoomAtual,
            altura: alturaMundo * zoomAtual
        };
    }, [uiState.zoom, uiStateRef]);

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
        if (dragInProgressRef.current && (uiState.tokenSendoArrastado || uiState.camadaSendoArrastada || uiState.tokensSelecionados.length > 0)) {
            if (uiState.tokenSendoArrastado) {
                const tokenId = uiState.tokenSendoArrastado.token.id;
                const tokenData = tokensState.find((t: Token) => t.id === tokenId);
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

                if (isMaster && finalizarCapturaArrasto) {
                    finalizarCapturaArrasto();
                }
            }

            dragInProgressRef.current = false;
            teveMovimentoRef.current = false;
        }
    }, [uiState, tokensState, emitirDragEnd, salvarToken, uiDispatch, teveMovimentoRef, dragInProgressRef, isMaster, finalizarCapturaArrasto]);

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
            return;
        }

        if (touches.length !== 1) return;

        const touch = touches[0];
        const relative = getRelativeTouch(touch);
        const mouseX = relative.x;
        const mouseY = relative.y;
        currentTouchId.current = touch.identifier;

        const tokenSobre = verificarSeMouseSobreToken(mouseX, mouseY, 'esquerdo');

        if (tokenSobre) {
            if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
            longPressTimerRef.current = window.setTimeout(() => {
                const tokenBloqueado = isTokenBloqueado(tokenSobre.token.id, tokenSobre.token);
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
            const canto = verificarResizeHandle(mouseX, mouseY, posicao.x, posicao.y, dimensoes.largura, dimensoes.altura, tokenRotacao);
            if (canto) {
                touchStartRef.current.isResize = true;
                touchStartRef.current.canto = canto;
                touchStartRef.current.token = tokenSobre;
            }
        }

        if (!touchStartRef.current?.isResize && uiState.tokenSelecionado !== null) {
            const tokenSelInfo = tokensComInfo[uiState.tokenSelecionado];
            if (tokenSelInfo && !isTokenBloqueado(tokenSelInfo.id, tokenSelInfo)) {
                const posicao = {
                    x: tokenSelInfo.posicaoTela?.x,
                    y: tokenSelInfo.posicaoTela?.y
                };
                const dimensoes = {
                    largura: tokenSelInfo.tamanhoTela?.larguraTela,
                    altura: tokenSelInfo.tamanhoTela?.alturaTela
                };
                const tokenRotacao = tokenSelInfo.rotacao || 0;
                const canto = verificarResizeHandle(mouseX, mouseY, posicao.x, posicao.y, dimensoes.largura, dimensoes.altura, tokenRotacao);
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
    }, [uiState, verificarSeMouseSobreToken, verificarResizeHandle, isTokenBloqueado, uiDispatch, tokensComInfo, containerRef, uiStateRef, tokensState]);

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
                    const tokenBloqueado = isTokenBloqueado(tokenSobre.token.id, tokenSobre.token);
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
                    const tokenBloqueado = isTokenBloqueado(tokenSobre.token.id, tokenSobre.token);
                    if (!tokenBloqueado) {
                        iniciarRedimensionamento(tokenSobre.token, tokenSobre.indice, touchStartRef.current.canto!, {
                            x: mouseX - tokenSobre.telaX,
                            y: mouseY - tokenSobre.telaY
                        });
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

                        const arrayAtual = isNevoa ? fov.camadasNevoa : tokensState;
                        const novosTokens = processarArrastoToken(
                            mouseX, mouseY, itemInfo, uiState.offsetArrasto, arrayAtual,
                            s.zoom, s.position, itemInfo.isGroupDrag || false,
                            itemInfo.isGroupDrag ? uiState.tokensSelecionados : []
                        );
                        if (isNevoa && fov.setCamadasNevoa) {
                            fov.setCamadasNevoa(novosTokens);
                        } else if (!isNevoa && setStateDirect) {
                            setStateDirect(novosTokens);
                        }
                        if (!isNevoa) {
                            const agora = Date.now();
                            const timeSinceLastEmit = agora - ultimoEmitRef.current;
                            const emitir = timeSinceLastEmit >= THROTTLE_MS;

                            if (emitir) {
                                ultimoEmitRef.current = agora;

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
                                const agora = Date.now();
                                if (agora - ultimoEmitCamadaRef.current >= THROTTLE_MS) {
                                    ultimoEmitCamadaRef.current = agora;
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
    }, [uiState, tokensState, fov, processarArrastoToken, processarRedimensionamento, setStateDirect, socket, tabletopId, emitirTokenMoved, emitirDragStart, isMaster, restringirPosicao, iniciarArrastoToken, iniciarRedimensionamento, trazerTokenParaFrente, emitirSelecao, isTokenBloqueado, iniciarCapturaArrasto, containerRef, uiStateRef, dragStartRef, isRightClickDragRef, movimentoIniciadoRef, rafRef, resizeInProgressRef, tokensComInfo]);

    const handleTouchEnd = useCallback((event: React.TouchEvent<HTMLDivElement>) => {
        event.preventDefault();

        if (longPressTimerRef.current) {
            clearTimeout(longPressTimerRef.current);
            longPressTimerRef.current = null;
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

                if (uiState.tokenRedimensionando && isMaster && finalizarCapturaArrasto) {
                    finalizarCapturaArrasto();
                }

                resizeInProgressRef.current = false;
                if (resizeStartStateRef.current) resizeStartStateRef.current = null;
            }

            if (uiState.tokenRedimensionando || uiState.camadaRedimensionando) uiDispatch({ type: 'STOP_RESIZE' });
            if (uiState.ui.isDragging) uiDispatch({ type: 'SET_UI_STATE', payload: { isDragging: false } });
            if (uiState.tokenSendoArrastado || uiState.camadaSendoArrastada) uiDispatch({ type: 'STOP_DRAG' });
        } else if (!touchStartRef.current?.hasMoved && touchStartRef.current?.token) {
            const tokenSobre = touchStartRef.current.token;
            if (tokenSobre) {
                const tokenBloqueado = isTokenBloqueado(tokenSobre.token.id, tokenSobre.token);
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

        uiDispatch({ type: 'SET_MOUSE_DOWN_INFO', payload: null });
        uiDispatch({ type: 'SET_UI_STATE', payload: { isClickingToken: false } });
    }, [uiState, tokensState, fov, finalizarArrasto, isMaster, salvarToken, emitirSelecao, isTokenBloqueado, finalizarCapturaArrasto, resizeStartStateRef, resizeInProgressRef, dragInProgressRef, teveMovimentoRef, isRightClickDragRef, isDraggingRef, uiDispatch]);

    return {
        handleMouseDown: handleTouchStart,
        handleMouseMove: handleTouchMove,
        handleMouseUp: handleTouchEnd
    };
}