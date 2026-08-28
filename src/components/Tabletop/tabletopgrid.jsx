import React, {
    useState,
    useRef,
    useEffect,
    useCallback,
    useMemo,
    useReducer,
} from 'react';
import TokenModal from '../TokenModal/TokenModal';
import {
    GridContainer,
    BarraLateral,
    CanvasDesenho,
    desenharBordaDeArrasto,
    desenharFallbackToken,
    desenharSelecao,
    getCorSheet,
} from '../TabletopDesign';
import { ModalNevoa } from './ModalNevoa';
import { MenuContextoToken } from './MenuContextoToken';
import {
    WORLD_WIDTH,
    WORLD_HEIGHT,
    TOLERANCIA_CLIQUE,
    RENDER_INTERVAL,
    BASE_GRID_SIZE,
    GRID_CONFIGS,
    clamp,
    isMobileDevice,
    getStorageKey,
    loadSavedView,
    computeScreenInfo,
    showFeedback,
} from './ConstantesMesa';
import { initialUIState, uiReducer } from './RedutorUI';
import { useMovimentoToken } from './useMovimentoToken';
import { useRedimensionamentoToken } from './useRedimensionamentoToken';
import { useEventosMouse } from './useEventosMouse';
import { useAtalhosTeclado } from './useAtalhosTeclado';
import {
    useSelecaoToken,
    calcularBoundingBoxGrupo,
} from './useSelecaoToken';
import { useRenderizacaoToken } from './useRenderizacaoToken';
import { useSincronizacaoTokens } from './HooksNovos/useSincronizacaoTokens';
import { useDragDropToken } from './HooksNovos/useDragDropToken';
import { useImageDropPaste } from './HooksNovos/useImageDropPaste';
import { useHistoricoTokens } from './HooksNovos/useHistoricoTokens';
import { useInterpolacaoTokens } from './HooksNovos/useInterpolacaoTokens';
import { useP2PImageSync } from '../../p2p/useP2PImageSync';
import { useNuvemFOV } from './NuvemFOV';
import { useMouseTabletop } from './MouseTabletop';
import { useMobileTabletop } from './Mobile/MobileTabletop';
import { useTabletopTokens } from '../../hooks/useTabletopTokens';
import { useRotacaoToken } from './useRotacaoToken';
import socket from '../../utils/socket';

function TabletopGrid({ isMaster = true, sheetId = null, playerName = null }) {
    const [isClient, setIsClient] = useState(false);
    const [modalTokenAberto, setModalTokenAberto] = useState(false);
    const [menuNevoaAberto, setMenuNevoaAberto] = useState(false);
    const [menuNevoaPosicao, setMenuNevoaPosicao] = useState({ x: 0, y: 0 });
    const tabletopId = 'default';

    useEffect(function () {
        setIsClient(true);
    }, []);

    const savedView = useMemo(function () {
        return loadSavedView(tabletopId, isMaster, sheetId, playerName);
    }, [tabletopId, isMaster, sheetId, playerName]);

    const customInitialState = {
        ...initialUIState,
        zoom: savedView.zoom,
        position: savedView.position,
    };
    const [estadoUI, despacharUI] = useReducer(uiReducer, customInitialState);

    useEffect(function () {
        try {
            const key = getStorageKey(tabletopId, isMaster, sheetId, playerName);
            const stateToSave = {
                zoom: estadoUI.zoom,
                position: estadoUI.position,
            };
            localStorage.setItem(key, JSON.stringify(stateToSave));
        } catch (e) {
            // ignorar erros de armazenamento
        }
    }, [estadoUI.zoom, estadoUI.position, tabletopId, isMaster, sheetId, playerName]);

    const {
        tokens,
        loading: tokensLoading,
        criarToken,
        atualizarToken,
        deletarToken,
    } = useTabletopTokens();

    const [tokensLocal, setTokensLocal] = useState([]);
    const tokensLocalRef = useRef(tokensLocal);
    const dbInitializedRef = useRef(false);

    useEffect(function () {
        tokensLocalRef.current = tokensLocal;
    }, [tokensLocal]);

    // Inicializa tokensLocal com dados do banco na primeira carga.
    useEffect(function () {
        if (tokens.length > 0 && !dbInitializedRef.current) {
            dbInitializedRef.current = true;
            setTokensLocal(tokens);

            tokens.forEach(function (token) {
                if (token.bloqueado) {
                    despacharUI({
                        type: 'SET_TOKEN_BLOCK',
                        payload: { tokenId: token.id, bloqueado: true },
                    });
                }
            });
        }
    }, [tokens]);

    // Interpolação OBR-style
    const interpolacao = useInterpolacaoTokens();

    // P2P WebRTC
    const p2p = useP2PImageSync({
        socket,
        tabletopId,
        onTokenImageReceived: useCallback(function (tokenId, imageUrl) {
            setTokensLocal(function (prev) {
                return prev.map(function (t) {
                    const matches = t.id === tokenId || t.tokenId === tokenId;
                    if (matches) {
                        return { ...t, imageUrl, imageBase64: null };
                    }
                    return t;
                });
            });
        }, []),
    });

    const {
        arrastosRemotos,
        emitirSelecao,
        emitirDeselecao,
        emitirDragStart,
        emitirDragEnd,
        emitirTokenMoved,
        emitirTokenCreated,
        emitirTokenDeleted,
        emitirTokenVisibilityChanged,
        emitirTokenLockChanged,
        emitirTokenInverted,
        emitirTokenZIndexChanged,
    } = useSincronizacaoTokens({
        socket,
        tabletopId,
        isMaster,
        sheetId,
        playerName,
        tokensLocalRef,
        onTokenUpdate: function (data, transform) {
            setTokensLocal(function (prev) {
                return transform(prev);
            });
        },
        onUIUpdate: function (action) {
            despacharUI(action);
        },
        onAnimateTarget: interpolacao.animateTo,
    });

    const menuAbertoTimestampRef = useRef(0);
    const estaArrastandoRef = useRef(false);
    const arrastoEmProgressoRef = useRef(false);
    const redimensionandoRef = useRef(false);
    const ignoreMouseTimeoutRef = useRef(null);
    const teveMovimentoRef = useRef(false);
    const isRightClickDragRef = useRef(false);
    const containerRef = useRef(null);
    const canvasRef = useRef(null);
    const menuRef = useRef(null);
    const cacheImagens = useRef(new Map());
    const inicioArrastoRef = useRef({ x: 0, y: 0 });
    const frameAnimacaoRef = useRef(null);
    const renderAgendadoRef = useRef(false);
    const ultimoRenderTimeRef = useRef(0);
    const contextRef = useRef(null);
    const renderCallbackRef = useRef(null);
    const uiStateRef = useRef(estadoUI);

    useEffect(function () {
        uiStateRef.current = estadoUI;
    }, [estadoUI]);

    // Hook para histórico de undo/redo
    const {
        tokensHistorico,
        canUndo: canUndoTokens,
        canRedo: canRedoTokens,
        handleUndo: handleUndoTokens,
        handleRedo: handleRedoTokens,
        capturarAcao,
        iniciarCapturaArrasto,
        finalizarCapturaArrasto,
        atualizarToken: atualizarTokenComHistorico,
        emitirTokenMoved: emitirTokenMovedComHistorico,
        emitirTokenCreated: emitirTokenCreatedComHistorico,
        emitirTokenDeleted: emitirTokenDeletedComHistorico,
        emitirTokenVisibilityChanged: emitirTokenVisibilityChangedComHistorico,
        emitirTokenLockChanged: emitirTokenLockChangedComHistorico,
        emitirTokenInverted: emitirTokenInvertedComHistorico,
        emitirTokenZIndexChanged: emitirTokenZIndexChangedComHistorico,
    } = useHistoricoTokens({
        isMaster,
        socket,
        tabletopId,
        tokensState: tokensLocal,
        setTokensDirect: setTokensLocal,
        atualizarToken,
        emitirTokenMoved,
        emitirTokenCreated,
        emitirTokenDeleted,
        emitirTokenVisibilityChanged,
        emitirTokenLockChanged,
        emitirTokenInverted,
        emitirTokenZIndexChanged,
    });

    const { processarArrastoToken } = useMovimentoToken();

    const salvarToken = useCallback(
        function (tokenId, dados) {
            atualizarTokenComHistorico(tokenId, dados);
            if (socket && socket.connected) {
                emitirTokenMovedComHistorico(tokenId, dados);
                emitirDragEnd(tokenId);
            }
        },
        [atualizarTokenComHistorico, emitirTokenMovedComHistorico, emitirDragEnd, socket]
    );

    const { processarRedimensionamento, resizeStartStateRef, redimensionandoRef: redimensionandoRefHook, finalizarRedimensionamento } = useRedimensionamentoToken({
        salvarToken,
        emitirTokenMoved: emitirTokenMovedComHistorico,
        emitirDragEnd,
    });

    const limitarPosicaoMapa = useCallback(
        function (novaX, novaY, zoom) {
            if (zoom === undefined) {
                zoom = estadoUI.zoom;
            }
            if (!containerRef.current) {
                return { x: novaX, y: novaY };
            }
            const rect = containerRef.current.getBoundingClientRect();
            const mundoLarguraZoom = WORLD_WIDTH * zoom;
            const mundoAlturaZoom = WORLD_HEIGHT * zoom;
            const minX = rect.width - mundoLarguraZoom;
            const maxX = 0;
            const minY = rect.height - mundoAlturaZoom;
            const maxY = 0;
            const xLimitado = clamp(novaX, minX, maxX);
            const yLimitado = clamp(novaY, minY, maxY);
            return { x: xLimitado, y: yLimitado };
        },
        [estadoUI.zoom]
    );

    const telaParaMundo = useCallback(
        function (mouseX, mouseY) {
            const x = (mouseX - estadoUI.position.x) / estadoUI.zoom;
            const y = (mouseY - estadoUI.position.y) / estadoUI.zoom;
            return { x, y };
        },
        [estadoUI.position, estadoUI.zoom]
    );

    const estaDentroDoElemento = useCallback(
        function (mouseX, mouseY, elemX, elemY, largura, altura) {
            return (
                mouseX >= elemX - TOLERANCIA_CLIQUE &&
                mouseX <= elemX + largura + TOLERANCIA_CLIQUE &&
                mouseY >= elemY - TOLERANCIA_CLIQUE &&
                mouseY <= elemY + altura + TOLERANCIA_CLIQUE
            );
        },
        []
    );

    const gradesVisiveis = useMemo(function () {
        const z = estadoUI.zoom;
        const TARGET_SCREEN_SIZE = 150; // Tamanho alvo da célula na tela (px)

        const allGrids = GRID_CONFIGS.map(function (config) {
            const size = BASE_GRID_SIZE * config.sizeMultiplier;
            const screenSize = size * z;
            return { size, screenSize, ...config };
        });

        allGrids.sort(function (a, b) {
            return b.sizeMultiplier - a.sizeMultiplier;
        });

        let primaryIdx = 0;
        let bestDiff = Infinity;
        for (let i = 0; i < allGrids.length; i++) {
            const diff = Math.abs(allGrids[i].screenSize - TARGET_SCREEN_SIZE);
            if (diff < bestDiff) {
                bestDiff = diff;
                primaryIdx = i;
            }
        }

        const strokeWidth = Math.max(0.5, 1 / z);
        const result = [];

        result.push({
            size: allGrids[primaryIdx].size,
            alpha: allGrids[primaryIdx].alpha,
            strokeWidth,
            threshold: allGrids[primaryIdx].zoomThreshold,
        });

        if (primaryIdx + 1 < allGrids.length) {
            const sub = allGrids[primaryIdx + 1];
            result.push({
                size: sub.size,
                alpha: sub.alpha,
                strokeWidth,
                threshold: sub.zoomThreshold,
            });
        }

        return result;
    }, [estadoUI.zoom]);

    const tokensInfo = useMemo(function () {
        return tokensLocal.map(function (token, indice) {
            const info = computeScreenInfo(
                token,
                indice,
                estadoUI.zoom,
                estadoUI.position,
                estadoUI.tokensBloqueados,
                'token'
            );
            const oculto = estadoUI.visibilidadeTokens[token.id] === true;
            const estaSelecionado =
                estadoUI.tokenSelecionado === indice ||
                estadoUI.tokensSelecionados.includes(indice);
            return {
                ...info,
                oculto: oculto,
                estaSelecionado: estaSelecionado,
            };
        });
    }, [
        tokensLocal,
        estadoUI.zoom,
        estadoUI.position,
        estadoUI.visibilidadeTokens,
        estadoUI.tokensBloqueados,
        estadoUI.tokenSelecionado,
        estadoUI.tokensSelecionados,
    ]);

    const { RotateButton } = useRotacaoToken({
        tokenSelecionado: estadoUI.tokenSelecionado,
        zoom: estadoUI.zoom,
        tokensInfo,
        arrastando: !!estadoUI.tokenSendoArrastado,
        onGirar: function (id, ang) {
            setTokensLocal(function (prev) {
                return prev.map(function (t) {
                    if (t.id === id) {
                        return { ...t, rotacao: ang };
                    }
                    return t;
                });
            });
            atualizarToken(id, { rotacao: ang }).catch(function () { });
            if (socket && socket.connected) {
                emitirTokenMovedComHistorico(id, { rotacao: ang });
            }
        },
        containerRef,
    });

    const nevoa = useNuvemFOV({
        isMaster,
        socket,
        tabletopId,
        onRenderCallback: function () {
            agendarRender();
        },
    });

    const camadasInfo = useMemo(function () {
        return nevoa.camadasNevoa.map(function (camada, indice) {
            return computeScreenInfo(
                camada,
                indice,
                estadoUI.zoom,
                estadoUI.position,
                estadoUI.camadasBloqueadas,
                'nevoa'
            );
        });
    }, [
        nevoa.camadasNevoa,
        estadoUI.zoom,
        estadoUI.position,
        estadoUI.camadasBloqueadas,
    ]);

    const todosItens = useMemo(function () {
        return [...tokensInfo, ...camadasInfo];
    }, [tokensInfo, camadasInfo]);

    const { verificarSeMouseSobreToken, tokenEstaNaAreaSelecao } = useSelecaoToken(
        tokensLocal,
        tokensInfo,
        estadoUI,
        estaDentroDoElemento
    );

    const pegarContextoCanvas = useCallback(function () {
        if (contextRef.current) {
            return contextRef.current;
        }
        const canvas = canvasRef.current;
        if (!canvas) {
            return null;
        }
        contextRef.current = canvas.getContext('2d', {
            willReadFrequently: true,
            alpha: true,
        });
        if (contextRef.current) {
            contextRef.current.imageSmoothingEnabled = true;
            contextRef.current.imageSmoothingQuality = 'high';
        }
        return contextRef.current;
    }, []);

    const desenharGrade = useCallback(function () {
        const contexto = pegarContextoCanvas();
        if (!contexto) {
            return;
        }

        contexto.save();
        contexto.translate(estadoUI.position.x, estadoUI.position.y);
        contexto.scale(estadoUI.zoom, estadoUI.zoom);

        for (let g = 0; g < gradesVisiveis.length; g++) {
            const grade = gradesVisiveis[g];
            contexto.strokeStyle = `rgba(255, 255, 255, ${grade.alpha})`;
            contexto.lineWidth = grade.strokeWidth;

            const stepsX = Math.round(WORLD_WIDTH / grade.size);
            for (let i = 0; i <= stepsX; i++) {
                const x = i * grade.size;
                contexto.beginPath();
                contexto.moveTo(x, 0);
                contexto.lineTo(x, WORLD_HEIGHT);
                contexto.stroke();
            }

            const stepsY = Math.round(WORLD_HEIGHT / grade.size);
            for (let j = 0; j <= stepsY; j++) {
                const y = j * grade.size;
                contexto.beginPath();
                contexto.moveTo(0, y);
                contexto.lineTo(WORLD_WIDTH, y);
                contexto.stroke();
            }
        }

        contexto.restore();
    }, [estadoUI.zoom, estadoUI.position, gradesVisiveis, pegarContextoCanvas]);

    const agendarRender = useCallback(function () {
        const agora = Date.now();

        if (agora - ultimoRenderTimeRef.current < RENDER_INTERVAL) {
            if (!renderAgendadoRef.current) {
                renderAgendadoRef.current = true;
                requestAnimationFrame(function () {
                    renderAgendadoRef.current = false;
                    ultimoRenderTimeRef.current = Date.now();
                    if (renderCallbackRef.current) {
                        renderCallbackRef.current();
                    }
                });
            }
            return;
        }

        ultimoRenderTimeRef.current = agora;
        if (renderCallbackRef.current) {
            renderCallbackRef.current();
        }
    }, []);

    const { renderizarTokens } = useRenderizacaoToken(
        estadoUI,
        cacheImagens,
        pegarContextoCanvas,
        agendarRender,
        desenharFallbackToken,
        desenharBordaDeArrasto,
        desenharSelecao,
        interpolacao.getDisplayPosition
    );

    useDragDropToken({
        isMaster,
        containerRef,
        setModalTokenAberto,
        criarToken,
        telaParaMundo,
        emitirTokenCreated: emitirTokenCreatedComHistorico,
        socket,
        onTokenCreated: function (tokenCriado) {
            setTokensLocal(function (prev) {
                return [...prev, tokenCriado];
            });
        },
        onTokenImageReady: function (tokenId, imageSource) {
            p2p.shareTokenImage(tokenId, imageSource);
        },
    });

    useImageDropPaste({
        isMaster,
        containerRef,
        criarToken,
        telaParaMundo,
        emitirTokenCreated: emitirTokenCreatedComHistorico,
        socket,
        onTokenCreated: function (tokenOtimista) {
            setTokensLocal(function (prev) {
                return [...prev, tokenOtimista];
            });
        },
        onTokenConfirmed: function (tempId, tokenReal) {
            setTokensLocal(function (prev) {
                if (tokenReal === null) {
                    return prev.filter(function (t) {
                        return t.id !== tempId;
                    });
                }
                return prev.map(function (t) {
                    if (t.id === tempId) {
                        return { ...tokenReal, _otimista: false };
                    }
                    return t;
                });
            });
        },
        onTokenImageReady: function (tokenId, imageSource) {
            p2p.shareTokenImage(tokenId, imageSource);
        },
    });

    useEffect(function () {
        nevoa.setUIStateRef(estadoUI.zoom, estadoUI.position);
    }, [nevoa, estadoUI.zoom, estadoUI.position]);

    const desenharItemArrastado = useCallback(
        function (contexto, arrastandoState, offsetIndice, nomeFallback, cor) {
            if (!arrastandoState) {
                return;
            }
            const itemInfo = todosItens[offsetIndice + arrastandoState.indice];
            if (!itemInfo) {
                return;
            }
            desenharBordaDeArrasto(
                contexto,
                itemInfo.posicaoTela.x,
                itemInfo.posicaoTela.y,
                itemInfo.tamanhoTela.larguraTela,
                itemInfo.tamanhoTela.alturaTela,
                nomeFallback,
                cor
            );
        },
        [todosItens]
    );

    const desenharArrastoProprio = useCallback(
        function (contexto) {
            desenharItemArrastado(
                contexto,
                estadoUI.tokenSendoArrastado,
                0,
                (estadoUI.tokenSendoArrastado && todosItens[estadoUI.tokenSendoArrastado.indice] ? todosItens[estadoUI.tokenSendoArrastado.indice].nome : ''),
                getCorSheet(sheetId)
            );
            desenharItemArrastado(
                contexto,
                estadoUI.camadaSendoArrastada,
                tokensInfo.length,
                'Névoa'
            );
        },
        [estadoUI, todosItens, tokensInfo.length, sheetId, desenharItemArrastado]
    );

    const desenharSelecoes = useCallback(
        function (contexto) {
            const { zoom, tokensSelecionados, tokenSelecionado, tokenSendoArrastado,
                camadasSelecionadas, camadaSelecionada, camadaSendoArrastada,
                tokenRedimensionando, camadaRedimensionando, areaSelecao } = estadoUI;

            // Helper: bounding box de um item individual
            function bboxDoItem(item) {
                if (!item) {
                    return null;
                }
                return {
                    x: item.posicaoTela.x,
                    y: item.posicaoTela.y,
                    largura: item.tamanhoTela.larguraTela,
                    altura: item.tamanhoTela.alturaTela,
                };
            }

            // Helper: filtro de itens válidos
            function itemValido(item, tipo) {
                if (!item) {
                    return false;
                }
                if (item.bloqueado) {
                    return false;
                }
                if (item.tipo !== tipo) {
                    return false;
                }
                if (!isMaster && item.oculto) {
                    return false;
                }
                return true;
            }

            // Grupo de tokens
            if (tokensSelecionados.length > 1) {
                const itens = tokensSelecionados
                    .map(function (i) { return todosItens[i]; })
                    .filter(function (item) { return itemValido(item, 'token'); });
                if (itens.length > 0) {
                    desenharSelecao(contexto, calcularBoundingBoxGrupo(itens), zoom, itens.length, true);
                }
            }

            // Token individual
            if (tokenSelecionado !== null && !tokenSendoArrastado && !camadaSendoArrastada && tokensSelecionados.length <= 1) {
                const item = todosItens[tokenSelecionado];
                if (itemValido(item, 'token')) {
                    if (!isMaster && item.oculto) {
                        return;
                    }
                    desenharSelecao(
                        contexto,
                        bboxDoItem(item),
                        zoom,
                        1,
                        true,
                        item.escala,
                        item.rotacao,
                        !!tokenRedimensionando
                    );
                }
            }

            // Grupo de camadas de névoa
            if (camadasSelecionadas.length > 1) {
                const offset = tokensInfo.length;
                const itens = camadasSelecionadas
                    .map(function (i) { return todosItens[offset + i]; })
                    .filter(function (item) { return itemValido(item, 'nevoa'); });
                if (itens.length > 0) {
                    desenharSelecao(contexto, calcularBoundingBoxGrupo(itens), zoom, itens.length, true);
                }
            }

            // Camada de névoa individual
            if (camadaSelecionada !== null && !camadaSendoArrastada && !tokenSendoArrastado) {
                const item = todosItens[tokensInfo.length + camadaSelecionada];
                if (itemValido(item, 'nevoa')) {
                    desenharSelecao(contexto, bboxDoItem(item), zoom, 1, true, item.escala, 0, !!camadaRedimensionando);
                }
            }

            // Área de seleção retangular
            if (areaSelecao.ativo) {
                desenharSelecao(contexto, {
                    x: Math.min(areaSelecao.inicioX, areaSelecao.fimX),
                    y: Math.min(areaSelecao.inicioY, areaSelecao.fimY),
                    largura: Math.abs(areaSelecao.fimX - areaSelecao.inicioX),
                    altura: Math.abs(areaSelecao.fimY - areaSelecao.inicioY),
                }, zoom, 1, false);
            }
        },
        [estadoUI, todosItens, tokensInfo.length, isMaster]
    );

    const desenharArrastoRemoto = useCallback(
        function (contexto) {
            if (arrastosRemotos && Object.keys(arrastosRemotos).length > 0) {
                Object.entries(arrastosRemotos).forEach(function (entry) {
                    const tokenId = entry[0];
                    const arrasto = entry[1];
                    const tokenIndex = tokensLocal.findIndex(function (t) {
                        return t.id === tokenId;
                    });
                    if (tokenIndex === -1) {
                        return;
                    }
                    const tokenInfo = todosItens[tokenIndex];
                    if (!tokenInfo || tokenInfo.bloqueado) {
                        return;
                    }
                    if (!isMaster && tokenInfo.oculto) {
                        return;
                    }
                    desenharBordaDeArrasto(
                        contexto,
                        tokenInfo.posicaoTela.x,
                        tokenInfo.posicaoTela.y,
                        tokenInfo.tamanhoTela.larguraTela,
                        tokenInfo.tamanhoTela.alturaTela,
                        arrasto.nome,
                        arrasto.cor
                    );
                });
            }
        },
        [arrastosRemotos, tokensLocal, todosItens, isMaster]
    );

    const renderizarTudo = useCallback(function () {
        const canvas = canvasRef.current;
        const container = containerRef.current;
        if (!canvas || !container) {
            return;
        }

        interpolacao.tick(performance.now());

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const rect = container.getBoundingClientRect();
        const widthCSS = rect.width;
        const heightCSS = rect.height;

        if (canvas.width !== widthCSS * dpr || canvas.height !== heightCSS * dpr) {
            canvas.width = widthCSS * dpr;
            canvas.height = heightCSS * dpr;
            canvas.style.width = widthCSS + 'px';
            canvas.style.height = heightCSS + 'px';
        }

        const contexto = pegarContextoCanvas();
        if (!contexto) {
            return;
        }

        contexto.clearRect(0, 0, canvas.width, canvas.height);
        contexto.setTransform(dpr, 0, 0, dpr, 0, 0);

        desenharGrade();

        renderizarTokens(contexto, todosItens, tokensInfo, isMaster);

        desenharArrastoProprio(contexto);
        desenharSelecoes(contexto);
        desenharArrastoRemoto(contexto);

        nevoa.renderizarNevoa(contexto, estadoUI.zoom, estadoUI.position);
    }, [
        todosItens,
        tokensInfo,
        isMaster,
        desenharGrade,
        renderizarTokens,
        pegarContextoCanvas,
        desenharArrastoProprio,
        desenharSelecoes,
        desenharArrastoRemoto,
        nevoa,
        estadoUI.zoom,
        estadoUI.position,
        interpolacao,
    ]);

    useEffect(function () {
        renderCallbackRef.current = renderizarTudo;
    }, [renderizarTudo]);

    useEffect(function () {
        const agora = Date.now();
        const tempoDesdeAbertura = agora - menuAbertoTimestampRef.current;

        if (estadoUI.menuContexto.aberto && tempoDesdeAbertura < 300) {
            return;
        }

        if (
            estadoUI.menuContexto.aberto &&
            (estadoUI.ui.isDragging ||
                estadoUI.tokenSendoArrastado ||
                estadoUI.camadaSendoArrastada)
        ) {
            despacharUI({ type: 'CLOSE_CONTEXT_MENU' });
        }
    }, [
        estadoUI.ui.isDragging,
        estadoUI.tokenSendoArrastado,
        estadoUI.camadaSendoArrastada,
        estadoUI.menuContexto.aberto,
        despacharUI,
    ]);

    useEffect(function () {
        if (estadoUI.menuContexto.aberto) {
            menuAbertoTimestampRef.current = Date.now();
        }
    }, [estadoUI.menuContexto.aberto]);

    const { handleWheel, handleDragOver } = useEventosMouse(
        estadoUI,
        despacharUI,
        containerRef,
        inicioArrastoRef,
        limitarPosicaoMapa
    );

    const handleTrazerParaFrente = useCallback(
        function (tokenId) {
            const token = tokensLocal.find(function (t) { return t.id === tokenId; });
            if (!token) {
                return;
            }

            const maxZIndex = Math.max(...tokensLocal.map(function (t) { return t.zIndex || 0; }), 0);
            const novoZIndex = maxZIndex + 1;

            setTokensLocal(function (prev) {
                return prev.map(function (t) {
                    if (t.id === tokenId) {
                        return { ...t, zIndex: novoZIndex };
                    }
                    return t;
                });
            });

            atualizarTokenComHistorico(tokenId, { zIndex: novoZIndex })
                .then(function () {
                    if (socket && socket.connected) {
                        emitirTokenZIndexChangedComHistorico(tokenId, novoZIndex);
                    }
                })
                .catch(function (err) {
                    console.error('[TabletopGrid] Erro ao atualizar token:', err);
                });
        },
        [tokensLocal, setTokensLocal, atualizarTokenComHistorico, socket, emitirTokenZIndexChangedComHistorico]
    );

    const commonProps = useMemo(function () {
        return {
            containerRef,
            dragStartRef: inicioArrastoRef,
            resizeStartStateRef,
            isDraggingRef: estaArrastandoRef,
            dragInProgressRef: arrastoEmProgressoRef,
            resizeInProgressRef: redimensionandoRef,
            teveMovimentoRef,
            isRightClickDragRef,
            rafRef: frameAnimacaoRef,
            uiState: estadoUI,
            uiStateRef,
            uiDispatch: despacharUI,
            tokensState: tokensLocal,
            tokensComInfo: tokensInfo,
            camadasComInfo: camadasInfo,
            converterMouseParaMundo: telaParaMundo,
            verificarSeMouseSobreToken,
            tokenEstaNaAreaSelecao,
            restringirPosicao: limitarPosicaoMapa,
            processarArrastoToken,
            processarRedimensionamento,
            setStateDirect: setTokensLocal,
            atualizarToken: atualizarTokenComHistorico,
            socket: socket,
            tabletopId: tabletopId,
            emitirSelecao: emitirSelecao,
            emitirDragStart: emitirDragStart,
            emitirDragEnd: emitirDragEnd,
            emitirTokenMoved: emitirTokenMovedComHistorico,
            fov: nevoa,
            trazerTokenParaFrente: handleTrazerParaFrente,
            finalizarRedimensionamento,
            redimensionandoRef: redimensionandoRefHook,
            isMaster,
            iniciarCapturaArrasto,
            finalizarCapturaArrasto,
            salvarToken,
        };
    }, [
        containerRef,
        inicioArrastoRef,
        resizeStartStateRef,
        estaArrastandoRef,
        arrastoEmProgressoRef,
        redimensionandoRef,
        teveMovimentoRef,
        isRightClickDragRef,
        frameAnimacaoRef,
        estadoUI,
        despacharUI,
        tokensLocal,
        tokensInfo,
        camadasInfo,
        telaParaMundo,
        verificarSeMouseSobreToken,
        tokenEstaNaAreaSelecao,
        limitarPosicaoMapa,
        processarArrastoToken,
        processarRedimensionamento,
        setTokensLocal,
        atualizarTokenComHistorico,
        socket,
        tabletopId,
        emitirSelecao,
        emitirDragStart,
        emitirDragEnd,
        emitirTokenMovedComHistorico,
        nevoa,
        handleTrazerParaFrente,
        finalizarRedimensionamento,
        redimensionandoRefHook,
        isMaster,
        iniciarCapturaArrasto,
        finalizarCapturaArrasto,
        salvarToken,
    ]);

    const isMobile = isMobileDevice();
    const mouseEvents = useMouseTabletop(commonProps);
    const mobileEvents = useMobileTabletop(commonProps);

    // Escolhe os manipuladores de acordo com o dispositivo
    let handleMouseDown, handleMouseMove, handleMouseUp;
    if (isMobile) {
        handleMouseDown = mobileEvents.handleMouseDown;
        handleMouseMove = mobileEvents.handleMouseMove;
        handleMouseUp = mobileEvents.handleMouseUp;
    } else {
        handleMouseDown = mouseEvents.handleMouseDown;
        handleMouseMove = mouseEvents.handleMouseMove;
        handleMouseUp = mouseEvents.handleMouseUp;
    }

    const createHistoryHandler = useCallback(
        function (actionFn, successMsg, emptyMsg) {
            return function () {
                if (!isMaster) {
                    showFeedback(despacharUI, 'Histórico não disponível para jogadores', 'warning');
                    return;
                }
                const resultado = actionFn();
                if (resultado) {
                    showFeedback(despacharUI, successMsg, 'success');
                } else {
                    showFeedback(despacharUI, emptyMsg, 'info');
                }
            };
        },
        [isMaster, despacharUI]
    );

    const handleUndo = useMemo(
        function () {
            return createHistoryHandler(handleUndoTokens, 'Ação desfeita', 'Nada para desfazer');
        },
        [createHistoryHandler, handleUndoTokens]
    );

    const handleRedo = useMemo(
        function () {
            return createHistoryHandler(handleRedoTokens, 'Ação refeita', 'Nada para refazer');
        },
        [createHistoryHandler, handleRedoTokens]
    );

    useAtalhosTeclado(handleUndo, handleRedo);

    useEffect(function () {
        pegarContextoCanvas();
        return function () {
            contextRef.current = null;
        };
    }, [pegarContextoCanvas]);

    useEffect(function () {
        agendarRender();
    }, [
        todosItens,
        estadoUI.tokenSendoArrastado,
        estadoUI.camadaSendoArrastada,
        estadoUI.tokenRedimensionando,
        estadoUI.camadaRedimensionando,
        estadoUI.tokenSelecionado,
        estadoUI.camadaSelecionada,
        estadoUI.zoom,
        estadoUI.position,
        estadoUI.areaSelecao,
        estadoUI.tokensSelecionados,
        estadoUI.camadasSelecionadas,
        estadoUI.visibilidadeTokens,
        estadoUI.tokensBloqueados,
        arrastosRemotos,
        agendarRender,
        nevoa.camadasNevoa,
    ]);

    useEffect(function () {
        if (estadoUI.ui.mostrarFeedback) {
            const timer = setTimeout(function () {
                despacharUI({ type: 'RESET_UI_FEEDBACK' });
            }, 500);
            return function () {
                clearTimeout(timer);
            };
        }
    }, [estadoUI.ui.mostrarFeedback, despacharUI]);

    useEffect(function () {
        const container = containerRef.current;
        if (!container) {
            return;
        }

        container.addEventListener('wheel', handleWheel, { passive: false });
        container.addEventListener('contextmenu', function (e) { e.preventDefault(); });

        if (isMobile) {
            container.addEventListener('touchstart', handleMouseDown, { passive: false });
            container.addEventListener('touchmove', handleMouseMove, { passive: false });
            container.addEventListener('touchend', handleMouseUp, { passive: false });
            container.addEventListener('touchcancel', handleMouseUp, { passive: false });
        } else {
            container.addEventListener('mousedown', handleMouseDown);
            window.addEventListener('mousemove', handleMouseMove);
            window.addEventListener('mouseup', handleMouseUp);
        }

        return function () {
            container.removeEventListener('wheel', handleWheel);
            container.removeEventListener('contextmenu', function (e) { e.preventDefault(); });

            if (isMobile) {
                container.removeEventListener('touchstart', handleMouseDown);
                container.removeEventListener('touchmove', handleMouseMove);
                container.removeEventListener('touchend', handleMouseUp);
                container.removeEventListener('touchcancel', handleMouseUp);
            } else {
                container.removeEventListener('mousedown', handleMouseDown);
                window.removeEventListener('mousemove', handleMouseMove);
                window.removeEventListener('mouseup', handleMouseUp);
            }
        };
    }, [handleWheel, handleMouseDown, handleMouseMove, handleMouseUp, isMobile]);

    useEffect(function () {
        if (!estadoUI.menuContexto.aberto) {
            return;
        }

        function handleClickFora(event) {
            if (event.button === 2) {
                return;
            }
            if (menuRef.current && !menuRef.current.contains(event.target)) {
                despacharUI({ type: 'CLOSE_CONTEXT_MENU' });
            }
        }

        document.addEventListener('mousedown', handleClickFora);
        document.addEventListener('touchstart', handleClickFora);
        return function () {
            document.removeEventListener('mousedown', handleClickFora);
            document.removeEventListener('touchstart', handleClickFora);
        };
    }, [estadoUI.menuContexto.aberto, despacharUI]);

    useEffect(function () {
        function bloquearMenu(e) { e.preventDefault(); }
        document.addEventListener('contextmenu', bloquearMenu);
        return function () {
            document.removeEventListener('contextmenu', bloquearMenu);
        };
    }, []);

    useEffect(function () {
        const idsTokens = new Set(tokensLocal.map(function (t) { return t.id; }));
        cacheImagens.current.forEach(function (_, id) {
            if (!idsTokens.has(id)) {
                cacheImagens.current.delete(id);
            }
        });
    }, [tokensLocal]);

    useEffect(function () {
        return function () {
            if (ignoreMouseTimeoutRef.current) {
                clearTimeout(ignoreMouseTimeoutRef.current);
            }
        };
    }, []);

    if (!isClient) {
        return React.createElement('div', {
            style: { width: '100%', height: '100%', backgroundColor: '#1a1a1a' }
        });
    }

    // Prepara conteúdo condicional JSX com if/else (usando variáveis)
    let barraLateralContent = null;
    if (isMaster) {
        barraLateralContent = React.createElement(React.Fragment, null,
            React.createElement(BarraLateral, {
                onAbrirModal: function () { setModalTokenAberto(function (prev) { return !prev; }); },
                onAbrirModalNevoa: function (event) {
                    const rect = event.currentTarget.getBoundingClientRect();
                    setMenuNevoaPosicao({ x: rect.right, y: rect.top });
                    setMenuNevoaAberto(true);
                },
                modoDesenhoAtivo: nevoa.modoDesenho,
            }),
            React.createElement(TokenModal, {
                open: modalTokenAberto,
                onClose: function () { setModalTokenAberto(false); }
            })
        );
    }

    const canvasElement = React.createElement(CanvasDesenho, { canvasRef: canvasRef });

    const gridContainerChildren = [
        barraLateralContent,
        canvasElement,
        RotateButton
    ].filter(Boolean);

    const gridContainerProps = {
        containerRef: containerRef,
        isDragging: estadoUI.ui.isDragging,
        onDragOver: handleDragOver,
        sx: { width: '100%', height: '100%' },
        children: gridContainerChildren
    };

    // Menu de contexto
    let menuContextoToken;
    if (estadoUI.menuContexto.aberto) {
        let estaOculto = false;
        let estaBloqueado = false;
        if (estadoUI.menuContexto.tipo === 'nevoa') {
            estaBloqueado = estadoUI.camadasBloqueadas && estadoUI.camadasBloqueadas[estadoUI.menuContexto.camadaId] === true;
        } else {
            estaOculto = estadoUI.visibilidadeTokens[estadoUI.menuContexto.tokenId] === true;
            estaBloqueado = estadoUI.tokensBloqueados[estadoUI.menuContexto.tokenId] === true;
        }

        menuContextoToken = React.createElement(MenuContextoToken, {
            ref: menuRef,
            aberto: estadoUI.menuContexto.aberto,
            x: estadoUI.menuContexto.x,
            y: estadoUI.menuContexto.y,
            tokenId: estadoUI.menuContexto.tokenId,
            camadaId: estadoUI.menuContexto.camadaId,
            tipo: estadoUI.menuContexto.tipo || 'token',
            grupoSelecionado: estadoUI.menuContexto.grupoSelecionado || [],
            tokenNome: estadoUI.menuContexto.tipo === 'nevoa'
                ? 'Camada de Névoa'
                : (estadoUI.menuContexto.token && estadoUI.menuContexto.token.nome || 'Token'),
            estaOculto: estaOculto,
            estaBloqueado: estaBloqueado,
            isMaster: isMaster,
            onFechar: function () { despacharUI({ type: 'CLOSE_CONTEXT_MENU' }); },
            deletarToken: deletarToken,
            atualizarToken: atualizarTokenComHistorico,
            socket: socket,
            tabletopId: tabletopId,
            nevoa: nevoa,
            despacharUI: despacharUI,
            emitirTokenDeleted: emitirTokenDeletedComHistorico,
            emitirTokenVisibilityChanged: emitirTokenVisibilityChangedComHistorico,
            emitirTokenLockChanged: emitirTokenLockChangedComHistorico,
            emitirTokenInverted: emitirTokenInvertedComHistorico,
            tokensLocal: tokensLocal,
            setTokensLocal: setTokensLocal,
        });
    } else {
        menuContextoToken = null;
    }

    // Modal de névoa
    let modalNevoaElement = null;
    if (isMaster) {
        modalNevoaElement = React.createElement(ModalNevoa, {
            aberto: menuNevoaAberto,
            onClose: function () { setMenuNevoaAberto(false); },
            posicao: menuNevoaPosicao,
            modoDesenho: nevoa.modoDesenho,
            ativarModoDesenho: nevoa.ativarModoDesenho,
            desativarModoDesenho: nevoa.desativarModoDesenho,
            limparTudo: nevoa.limparTudo,
            desfazer: nevoa.desfazer,
        });
    }

    return React.createElement(React.Fragment, null,
        React.createElement(GridContainer, gridContainerProps),
        menuContextoToken,
        modalNevoaElement
    );
}

export default TabletopGrid;