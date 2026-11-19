import React, {
    useState,
    useRef,
    useLayoutEffect,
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
    MIN_ZOOM,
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
    screenToWorld,
    worldToScreen,
} from './ConstantesMesa';
import { initialUIState, uiReducer } from './RedutorUI';
import { useMovimentoToken } from './useMovimentoToken';
import { useRedimensionamentoToken } from './useRedimensionamentoToken';
import { useEventosMouse } from './useEventosMouse';
import { useAtalhosTeclado } from './useAtalhosTeclado';
import {
    useSelecaoToken,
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
import { getMaxZIndex, calcularBoundingBoxGrupo, calcularBoundingBoxTela, excluirTokensEmLote } from './UtilitariosToken';

// Tipos locais temporários (substituir pelos tipos reais quando os hooks forem convertidos)
type Token = any;
type CamadaNevoa = any;
type EstadoUI = any;

interface TabletopGridProps {
    isMaster?: boolean;
    sheetId?: string | null;
    playerName?: string | null;
}

function TabletopGrid({ isMaster = true, sheetId = null, playerName = null }: TabletopGridProps) {
    {
        const __w: any = window as any;
        if (typeof window !== 'undefined') {
            const agora = performance.now();
            const r = (__w.__rc = __w.__rc || { n: 0, last: agora, gapMax: 0, ult: agora });
            r.n++;
            __w.__rs = agora;
            __w.__rs = agora;
            r.gapMax = Math.max(r.gapMax, agora - r.last);
            r.last = agora;
            if (agora - r.ult > 2000) {
                console.log('[PERF react] renders/s=' + (r.n / 2).toFixed(0) + ' gapMaxEntreRenders=' + r.gapMax.toFixed(0) + 'ms');
                __w.__rc = { n: 0, last: agora, gapMax: 0, ult: agora };
            }
        }
    }
    useLayoutEffect(() => {
        const __w: any = window as any;
        if (!__w.__rs) return;
        const d = performance.now() - __w.__rs;
        const c = (__w.__rcm = __w.__rcm || { n: 0, soma: 0, max: 0, ult: performance.now() });
        c.n++; c.soma += d; c.max = Math.max(c.max, d);
        if (performance.now() - c.ult > 2000) {
            console.log('[PERF commit] renders=' + c.n + ' render+commit(med/max)=' + (c.soma / c.n).toFixed(1) + '/' + c.max.toFixed(0) + 'ms');
            __w.__rcm = { n: 0, soma: 0, max: 0, ult: performance.now() };
        }
    });
    useLayoutEffect(() => {
        const __w: any = window as any;
        if (!__w.__rs) return;
        const d = performance.now() - __w.__rs;
        const c = (__w.__rcm = __w.__rcm || { n: 0, soma: 0, max: 0, ult: performance.now() });
        c.n++; c.soma += d; c.max = Math.max(c.max, d);
        if (performance.now() - c.ult > 2000) {
            console.log('[PERF commit] renders=' + c.n + ' render+commit(med/max)=' + (c.soma / c.n).toFixed(1) + '/' + c.max.toFixed(0) + 'ms');
            __w.__rcm = { n: 0, soma: 0, max: 0, ult: performance.now() };
        }
    });
    const [isClient, setIsClient] = useState<boolean>(false);
    const [modalTokenAberto, setModalTokenAberto] = useState<boolean>(false);
    const [menuNevoaAberto, setMenuNevoaAberto] = useState<boolean>(false);
    const [menuNevoaPosicao, setMenuNevoaPosicao] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
    const tabletopId = 'default';

    useEffect(() => {
        setIsClient(true);
    }, []);

    const savedView = useMemo(() => {
        return loadSavedView(tabletopId, isMaster, sheetId, playerName);
    }, [tabletopId, isMaster, sheetId, playerName]);

    const customInitialState: EstadoUI = {
        ...initialUIState,
        zoom: savedView.zoom,
        position: savedView.position,
    };
    const [estadoUI, despacharUI] = useReducer(uiReducer, customInitialState);

    useEffect(() => {
        // Espera 300ms sem mudança antes de gravar. Enquanto o mapa está sendo
        // arrastado ou o zoom está girando, o timer é cancelado e reiniciado,
        // então só a posição final é gravada.
        const timer = setTimeout(() => {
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
        }, 300);

        return () => clearTimeout(timer);
    }, [estadoUI.zoom, estadoUI.position, tabletopId, isMaster, sheetId, playerName]);

    const {
        tokens,
        loading: tokensLoading,
        criarToken,
        atualizarToken,
        deletarToken,
    } = useTabletopTokens();

    // Ref sempre atualizado de forma síncrona — o setState agenda o render, mas a ref
    // já reflete o próximo valor imediatamente. Isso evita closures estagnadas em
    // hooks que leem tokensState de useCallback (ex: useHistoricoTokens).
    const tokensLocalRef = useRef<Token[]>([]);
    const [tokensLocal, setTokensLocalState] = useState<Token[]>([]);
    const dbInitializedRef = useRef<boolean>(false);
    const gestureInProgressRef = useRef<boolean>(false);
    const nevoaUpdaterRef = useRef<React.Dispatch<React.SetStateAction<any[]>> | null>(null);

    const setTokensLocal = useCallback<React.Dispatch<React.SetStateAction<Token[]>>>((updater) => {
        const prev = tokensLocalRef.current;
        const next = typeof updater === 'function'
            ? (updater as (p: Token[]) => Token[])(prev)
            : updater;
        tokensLocalRef.current = next;
        setTokensLocalState(next);
    }, []);

    // Aplica patch parcial em um token por id (ou tokenId) — cobre tokens otimistas
    // que ainda podem ter o id temporário em tokenId.
    const patchTokenLocal = useCallback((id: string, patch: Partial<Token>) => {
        setTokensLocal(prev => prev.map(t =>
            (t.id === id || t.tokenId === id) ? { ...t, ...patch } : t
        ));
    }, [setTokensLocal]);

    const adicionarTokenLocal = useCallback((token: Token) => {
        setTokensLocal(prev => {
            // A TRAVA DE SEGURANÇA: Se o token já existe na tela (seja pelo ID real ou temporário),
            // a gente ignora a duplicação e mantém o que já está lá.
            const jaExiste = prev.some(t => t.id === token.id || (t.tokenId && t.tokenId === token.tokenId));
            if (jaExiste) {
                console.warn(`[Duplicata Bloqueada] O token ${token.id} já estava na tela.`);
                return prev;
            }
            return [...prev, token];
        });
    }, [setTokensLocal]);

    const emitirSeOnline = useCallback((fn: (() => void) | undefined) => {
        if (socket?.connected && fn) {
            console.log('[TabletopGrid] emitindo via socket');
            fn();
        }
    }, [socket]);

    useEffect(() => {
        if (tokens.length > 0 && !dbInitializedRef.current) {
            dbInitializedRef.current = true;
            setTokensLocal(tokens);

            tokens.forEach((token: Token) => {
                if (token.bloqueado) {
                    despacharUI({
                        type: 'SET_TOKEN_BLOCK',
                        payload: { tokenId: token.id, bloqueado: true },
                    });
                }
            });
        }
    }, [tokens]);

    // Mantém a ref de gesto em sincronia com o reducer de UI.
    // Ref (não state) para o callback do socket ficar estável — sem
    // re-registro de listener a cada frame de drag.
    useEffect(() => {
        gestureInProgressRef.current = !!(
            estadoUI.tokenSendoArrastado ||
            estadoUI.camadaSendoArrastada ||
            estadoUI.tokenRedimensionando ||
            estadoUI.camadaRedimensionando
        );
    }, [
        estadoUI.tokenSendoArrastado,
        estadoUI.camadaSendoArrastada,
        estadoUI.tokenRedimensionando,
        estadoUI.camadaRedimensionando,
    ]);

    const handleStateSnapshot = useCallback((s: { tokens: Token[]; nevoa?: any[]; serverTime?: string }) => {
        if (gestureInProgressRef.current) {
            console.warn('[state] snapshot descartado — gesto em andamento');
            return;
        }

        console.log(
            '%c[state] aplicando snapshot',
            'color:lime;font-weight:bold',
            '| tokens:', s.tokens.length,
            '| nevoa:', s.nevoa?.length ?? 0,
            '| serverTime:', s.serverTime
        );

        // Substitui tokensLocal inteiro. Não faz merge: o snapshot é a
        // verdade canônica do servidor nesse instante.
        setTokensLocal(s.tokens);
        dbInitializedRef.current = true;

        if (s.nevoa && nevoaUpdaterRef.current) {
            nevoaUpdaterRef.current(s.nevoa.map((c: any) => ({ ...c, tipo: 'nevoa' })));
        }
    }, [setTokensLocal]);

    const interpolacao = useInterpolacaoTokens();

    const p2p = useP2PImageSync({
        socket,
        tabletopId,
        onTokenImageReceived: useCallback((tokenId: string, imageUrl: string) => {
            patchTokenLocal(tokenId, { imageUrl, imageBase64: null });
        }, [patchTokenLocal]),
    });

    const handleTokenUpdate = useCallback(
        (data: any, transform: (prev: Token[]) => Token[]) => {
            setTokensLocal((prev: Token[]) => transform(prev));
        },
        [setTokensLocal]
    );

    const handleUIUpdate = useCallback(
        (action: any) => {
            despacharUI(action);
        },
        [despacharUI]
    );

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
        onStateSnapshot: handleStateSnapshot,
        onTokenUpdate: handleTokenUpdate,
        onUIUpdate: handleUIUpdate,
        onAnimateTarget: interpolacao.animateTo,
    });

    const menuAbertoTimestampRef = useRef<number>(0);
    const estaArrastandoRef = useRef<boolean>(false);
    const arrastoEmProgressoRef = useRef<boolean>(false);
    const redimensionandoRef = useRef<boolean>(false);
    const ignoreMouseTimeoutRef = useRef<number | null>(null);
    const teveMovimentoRef = useRef<boolean>(false);
    const isRightClickDragRef = useRef<boolean>(false);
    const containerRef = useRef<HTMLDivElement | null>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const menuRef = useRef<HTMLDivElement | null>(null);
    const cacheImagens = useRef<Map<string, HTMLImageElement>>(new Map());
    const inicioArrastoRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
    const frameAnimacaoRef = useRef<number | null>(null);
    const renderAgendadoRef = useRef<boolean>(false);
    const ultimoRenderTimeRef = useRef<number>(0);
    const contextRef = useRef<CanvasRenderingContext2D | null>(null);
    const renderCallbackRef = useRef<(() => void) | null>(null);
    const dragPreviewRef = useRef<Token[] | null>(null);
    const itensFrameRef = useRef<any[]>([]);
    const uiStateRef = useRef<EstadoUI>(estadoUI);
    const containerSizeRef = useRef({ width: 0, height: 0 });
    const [tamanhoContainer, setTamanhoContainer] = useState({ width: 0, height: 0 });

    useEffect(() => {
        uiStateRef.current = estadoUI;
    }, [estadoUI]);

    useEffect(() => {
        if (!isClient) return;
        const el = containerRef.current;
        if (!el) return;

        const updateSize = () => {
            const rect = el.getBoundingClientRect();
            containerSizeRef.current = { width: rect.width, height: rect.height };
            setTamanhoContainer({ width: rect.width, height: rect.height });
        };

        updateSize();
        const observer = new ResizeObserver(updateSize);
        observer.observe(el);

        return () => observer.disconnect();
    }, [isClient]);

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
        tokensRef: tokensLocalRef,
        despacharUI,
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

    // Ultima versao (updatedAt) confirmada pelo servidor por token.
    // O updatedAt dentro do estado pode ser sobrescrito por copias velhas
    // do token durante o arrasto; este ref nao.
    const versaoConfirmadaRef = useRef<Map<string, string>>(new Map());

    const atualizarComVersao = useCallback(
        async (tokenId: string, dados: any, esperado?: string) => {
            const conhecida = versaoConfirmadaRef.current.get(tokenId);
            const usar =
                conhecida && (!esperado || new Date(conhecida).getTime() > new Date(esperado).getTime())
                    ? conhecida
                    : esperado;
            console.log('[LOG versao]', tokenId.slice(-6), 'conhecida=', conhecida, 'esperado=', esperado, 'usar=', usar);
            const resultado = await atualizarTokenComHistorico(tokenId, dados, usar);
            const nova = resultado?.data?.updatedAt ?? resultado?.current?.updatedAt;
            if (nova) versaoConfirmadaRef.current.set(tokenId, nova);
            return resultado;
        },
        [atualizarTokenComHistorico]
    );

    // Fila por token: serializa os PUTs para o seguinte sair com o
    // updatedAt novo, em vez de reusar a versao antiga e tomar 409.
    const filaSalvarRef = useRef<Map<string, Promise<void>>>(new Map());

    const enfileirarPorToken = useCallback(
        (tokenId: string, tarefa: () => Promise<void>): Promise<void> => {
            const anterior = filaSalvarRef.current.get(tokenId) ?? Promise.resolve();
            const atual = anterior.catch(() => { }).then(tarefa);
            filaSalvarRef.current.set(tokenId, atual);
            atual.catch(() => { }).finally(() => {
                if (filaSalvarRef.current.get(tokenId) === atual) {
                    filaSalvarRef.current.delete(tokenId);
                }
            });
            return atual;
        },
        []
    );

    const salvarToken = useCallback(
        (tokenId: string, dados: any): Promise<void> => {
            const executar = async () => {
                const tokenAtual = tokensLocalRef.current.find(
                    (t: Token) => t.id === tokenId || t.tokenId === tokenId
                );
                const expectedUpdatedAt = tokenAtual?.updatedAt;

                console.log('[LOG salvar] ini', tokenId.slice(-6), 'esperado=', expectedUpdatedAt, 'dados=', JSON.stringify(dados), Math.round(performance.now()));
                const resultado = await atualizarComVersao(tokenId, dados, expectedUpdatedAt);
                console.log('[LOG salvar] fim', tokenId.slice(-6), 'ok=', resultado?.ok, 'code=', resultado?.code, 'novo=', resultado?.data?.updatedAt, 'banco=', resultado?.current?.updatedAt, 'refAgora=', tokensLocalRef.current.find((t: Token) => t.id === tokenId || t.tokenId === tokenId)?.updatedAt, Math.round(performance.now()));

                if (resultado?.ok) {
                    // Sincroniza o updatedAt novo no ref local, para o próximo PUT
                    // usar a versão que o servidor acabou de confirmar.
                    if (resultado.data?.updatedAt) {
                        patchTokenLocal(tokenId, { updatedAt: resultado.data.updatedAt });
                    }
                    emitirSeOnline(() => {
                        emitirTokenMovedComHistorico(tokenId, dados);
                        emitirDragEnd(tokenId);
                    });
                } else if (resultado?.code === 'STALE_WRITE' && resultado.current) {
                    // Servidor tem versão mais nova: aplica o estado real e NÃO emite.
                    // Os outros clientes já estão corretos; emitir sobrescreveria e
                    // causaria o "volta pra trás" que estamos eliminando.
                    console.warn('[salvarToken] STALE_WRITE — estado resincronizado');
                    patchTokenLocal(tokenId, resultado.current);
                } else {
                    console.error('[salvarToken] falha ao persistir', resultado);
                }
            };

            return enfileirarPorToken(tokenId, executar);
        },
        [
            enfileirarPorToken,
            tokensLocalRef,
            patchTokenLocal,
            atualizarTokenComHistorico,
            emitirSeOnline,
            emitirTokenMovedComHistorico,
            emitirDragEnd,
        ]
    );

    const { processarRedimensionamento, resizeStartStateRef, redimensionandoRef: redimensionandoRefHook, finalizarRedimensionamento } = useRedimensionamentoToken({
        salvarToken,
        emitirTokenMoved: emitirTokenMovedComHistorico,
        emitirDragEnd,
    });

    const limitarPosicaoMapa = useCallback(
        (novaX: number, novaY: number, zoom?: number) => {
            const zoomAtual = zoom ?? estadoUI.zoom;
            if (!containerRef.current) {
                return { x: novaX, y: novaY };
            }
            const { width, height } = containerSizeRef.current;
            const mundoLarguraZoom = WORLD_WIDTH * zoomAtual;
            const mundoAlturaZoom = WORLD_HEIGHT * zoomAtual;

            let minX = width - mundoLarguraZoom;
            let maxX = 0;
            let minY = height - mundoAlturaZoom;
            let maxY = 0;

            // Correção matemática: Se o mapa for menor que a tela,
            // permite que ele seja movimentado livremente sem travar no canto.
            if (mundoLarguraZoom < width) {
                minX = 0;
                maxX = width - mundoLarguraZoom;
            }
            if (mundoAlturaZoom < height) {
                minY = 0;
                maxY = height - mundoAlturaZoom;
            }

            const xLimitado = clamp(novaX, minX, maxX);
            const yLimitado = clamp(novaY, minY, maxY);
            return { x: xLimitado, y: yLimitado };
        },
        [estadoUI.zoom]
    );

    // Zoom mínimo dinâmico: o mundo nunca pode ficar menor que o container,
    // senão sobra uma faixa vazia ao redor do mapa.
    const calcularZoomMinimo = useCallback(() => {
        const { width, height } = containerSizeRef.current;
        if (!width || !height) return MIN_ZOOM;
        return Math.max(MIN_ZOOM, width / WORLD_WIDTH, height / WORLD_HEIGHT);
    }, []);

    // Se o container cresceu (ou o zoom salvo é menor que o mínimo), sobe o zoom.
    useEffect(() => {
        if (!tamanhoContainer.width || !tamanhoContainer.height) return;
        const zoomMin = calcularZoomMinimo();
        if (estadoUI.zoom < zoomMin) {
            despacharUI({ type: 'SET_ZOOM', payload: zoomMin });
        }
    }, [tamanhoContainer, estadoUI.zoom, calcularZoomMinimo]);

    // Re-limita a posição quando o container muda de tamanho, quando o zoom muda
    // e na montagem (corrige posição vinda do localStorage).
    useEffect(() => {
        if (!tamanhoContainer.width || !tamanhoContainer.height) return;
        const { x, y } = limitarPosicaoMapa(estadoUI.position.x, estadoUI.position.y);
        if (x !== estadoUI.position.x || y !== estadoUI.position.y) {
            despacharUI({ type: 'SET_POSITION', payload: { x, y } });
        }
    }, [tamanhoContainer, estadoUI.zoom, limitarPosicaoMapa]);

    // Conversão tela->mundo usando utilitário importado
    const telaParaMundo = useCallback(
        (mouseX: number, mouseY: number) => {
            return screenToWorld(mouseX, mouseY, estadoUI.zoom, estadoUI.position);
        },
        [estadoUI.position, estadoUI.zoom]
    );

    const estaDentroDoElemento = useCallback(
        (mouseX: number, mouseY: number, elemX: number, elemY: number, largura: number, altura: number) => {
            return (
                mouseX >= elemX - TOLERANCIA_CLIQUE &&
                mouseX <= elemX + largura + TOLERANCIA_CLIQUE &&
                mouseY >= elemY - TOLERANCIA_CLIQUE &&
                mouseY <= elemY + altura + TOLERANCIA_CLIQUE
            );
        },
        []
    );

    const gradesVisiveis = useMemo(() => {
        const z = estadoUI.zoom;
        const TARGET_SCREEN_SIZE = 150;

        const allGrids = GRID_CONFIGS.map((config: any) => {
            const size = BASE_GRID_SIZE * config.sizeMultiplier;
            const screenSize = size * z;
            return { size, screenSize, ...config };
        });

        allGrids.sort((a: any, b: any) => b.sizeMultiplier - a.sizeMultiplier);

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
        const result: any[] = [];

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

    const tokensInfo = useMemo(() => {
        return tokensLocal.map((token: Token, indice: number) => {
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
        tokensSelecionados: estadoUI.tokensSelecionados,
        zoom: estadoUI.zoom,
        tokensInfo,
        arrastando: !!estadoUI.tokenSendoArrastado,
        onGirar: (id: string, ang: number) => {

            patchTokenLocal(id, { rotacao: ang });
            emitirSeOnline(() => emitirTokenMoved(id, { rotacao: ang }));
        },
        onFinalizarGirar: async (id: string, ang: number) => {
            const tokenAtual = tokensLocalRef.current.find(
                (t: Token) => t.id === id || t.tokenId === id
            );

            console.log('🔄 [ROTAÇÃO] Tentando girar:', {
                id,
                posicaoAntes: tokenAtual ? { x: tokenAtual.x, y: tokenAtual.y } : 'não achou'
            });

            const expectedUpdatedAt = tokenAtual?.updatedAt;
            const resultado = await atualizarComVersao(id, { rotacao: ang }, expectedUpdatedAt);

            if (resultado?.ok) {
                if (resultado.data?.updatedAt) {
                    patchTokenLocal(id, { updatedAt: resultado.data.updatedAt });
                }
                emitirSeOnline(() => emitirTokenMoved(id, { rotacao: ang }));
            } else if (resultado?.code === 'STALE_WRITE' && resultado.current) {
                console.warn('[onFinalizarGirar] STALE_WRITE — rotação resincronizada');

                console.log('🚨 [ROTAÇÃO] Deu 409 STALE_WRITE! O banco mandou:', {
                    x: resultado.current.x,
                    y: resultado.current.y
                });

                patchTokenLocal(id, resultado.current);
            }
        },
        containerRef,
    });

    const nevoa = useNuvemFOV({
        isMaster,
        socket,
        tabletopId,
        onRenderCallback: () => {
            agendarRender();
        },
    });

    useEffect(() => {
        if (nevoa && nevoa.setCamadasNevoa) {
            nevoaUpdaterRef.current = nevoa.setCamadasNevoa;
        }
    }, [nevoa]);

    const camadasInfo = useMemo(() => {
        return nevoa.camadasNevoa.map((camada: any, indice: number) => {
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

    const todosItens = useMemo(() => {
        return [...tokensInfo, ...camadasInfo];
    }, [tokensInfo, camadasInfo]);

    const { verificarSeMouseSobreToken, tokenEstaNaAreaSelecao } = useSelecaoToken(
        tokensLocal,
        tokensInfo,
        estaDentroDoElemento
    );

    const pegarContextoCanvas = useCallback(() => {
        if (contextRef.current) {
            return contextRef.current;
        }
        const canvas = canvasRef.current;
        if (!canvas) {
            return null;
        }
        contextRef.current = canvas.getContext('2d', {
            alpha: true,
        });
        if (contextRef.current) {
            contextRef.current.imageSmoothingEnabled = true;
            contextRef.current.imageSmoothingQuality = 'high';
        }
        return contextRef.current;
    }, []);

    const desenharGrade = useCallback(() => {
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

            // Um único caminho por grade: todas as linhas entram no mesmo
            // beginPath e o stroke() roda uma vez só.
            contexto.beginPath();

            // floor: as linhas não passam do fim do mundo
            const stepsX = Math.floor(WORLD_WIDTH / grade.size);
            for (let i = 0; i <= stepsX; i++) {
                const x = i * grade.size;
                contexto.moveTo(x, 0);
                contexto.lineTo(x, WORLD_HEIGHT);
            }

            const stepsY = Math.floor(WORLD_HEIGHT / grade.size);
            for (let j = 0; j <= stepsY; j++) {
                const y = j * grade.size;
                contexto.moveTo(0, y);
                contexto.lineTo(WORLD_WIDTH, y);
            }

            contexto.stroke();
        }

        contexto.restore();
    }, [estadoUI.zoom, estadoUI.position, gradesVisiveis, pegarContextoCanvas]);

    const agendarRender = useCallback(() => {
        const agora = Date.now();

        if (agora - ultimoRenderTimeRef.current < RENDER_INTERVAL) {
            if (!renderAgendadoRef.current) {
                renderAgendadoRef.current = true;
                requestAnimationFrame(() => {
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
        onTokenCreated: (tokenCriado: Token) => {
            console.log('👻 [MESA] Token adicionado:', {
                id: tokenCriado.id,
                nome: tokenCriado.nome,
                x: tokenCriado.x,
                y: tokenCriado.y,
                parentId: tokenCriado.parentId,
                _otimista: tokenCriado._otimista
            });
            adicionarTokenLocal(tokenCriado);
        },
        onTokenImageReady: (tokenId: string, imageSource: string) => {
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
        onTokenCreated: (tokenOtimista: Token) => {
            adicionarTokenLocal(tokenOtimista);
        },
        onTokenConfirmed: (tempId: string, tokenReal: Token | null) => {
            // A LIMPEZA DO FANTASMA
            // Cancela qualquer animação do token temporário e do real
            if (interpolacao && interpolacao.cancelAnimation) {
                interpolacao.cancelAnimation(tempId);
                if (tokenReal) {
                    interpolacao.cancelAnimation(tokenReal.id);
                }
            }

            setTokensLocal((prev: Token[]) => {
                if (tokenReal === null) {
                    return prev.filter((t: Token) => t.id !== tempId);
                }

                // Se o Socket foi mais rápido e o token real já está na tela, só remove o temporário
                const alreadyExists = prev.some((t: Token) => t.id === tokenReal.id && t.id !== tempId);
                if (alreadyExists) {
                    return prev.filter((t: Token) => t.id !== tempId);
                }

                // Se o Socket não foi mais rápido, substituímos o temporário pelo real
                return prev.map((t: Token) => {
                    if (t.id === tempId) {
                        return { ...tokenReal, _otimista: false };
                    }
                    return t;
                });
            });
        },
        onTokenImageReady: (tokenId: string, imageSource: string) => {
            p2p.shareTokenImage(tokenId, imageSource);
        },
    });

    useEffect(() => {
        nevoa.setUIStateRef(estadoUI.zoom, estadoUI.position);
    }, [nevoa, estadoUI.zoom, estadoUI.position]);

    const desenharItemArrastado = useCallback(
        (contexto: CanvasRenderingContext2D, arrastandoState: any, offsetIndice: number, nomeFallback: string, cor: string) => {
            if (!arrastandoState) {
                return;
            }
            const itemInfo = itensFrameRef.current[offsetIndice + arrastandoState.indice];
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
                cor,
                itemInfo.tipo === 'token' ? (itemInfo.rotacao || 0) : 0
            );
        },
        [todosItens]
    );

    const desenharArrastoProprio = useCallback(
        (contexto: CanvasRenderingContext2D) => {
            desenharItemArrastado(
                contexto,
                estadoUI.tokenSendoArrastado,
                0,
                (isMaster ? 'Mestre' : playerName || 'Jogador'),
                getCorSheet(sheetId)
            );
            desenharItemArrastado(
                contexto,
                estadoUI.camadaSendoArrastada,
                tokensInfo.length,
                'Névoa',
                getCorSheet(sheetId)
            );
        },
        [estadoUI, todosItens, tokensInfo.length, sheetId, desenharItemArrastado]
    );

    // Função auxiliar para desenhar seleção de um grupo de itens (tokens ou camadas)
    const desenharSelecaoDeItens = useCallback((
        contexto: CanvasRenderingContext2D,
        indicesSelecionados: number[],
        offset: number,
        tipo: 'token' | 'nevoa',
        zoom: number,
        isMaster: boolean
    ) => {
        const itens = indicesSelecionados
            .map((i: number) => itensFrameRef.current[offset + i])
            .filter((item: any) => {
                if (!item) return false;
                if (item.bloqueado) return false;
                if (item.tipo !== tipo) return false;
                if (!isMaster && item.oculto) return false;
                return true;
            });

        if (itens.length === 0) return;

        if (itens.length > 1) {
            desenharSelecao(contexto, calcularBoundingBoxTela(itens), zoom, itens.length, true);
        } else {
            const item = itens[0];
            desenharSelecao(
                contexto,
                {
                    x: item.posicaoTela.x,
                    y: item.posicaoTela.y,
                    largura: item.tamanhoTela.larguraTela,
                    altura: item.tamanhoTela.alturaTela,
                },
                zoom,
                1,
                true,
                item.escala,
                item.rotacao || 0,
                !!estadoUI.tokenRedimensionando || !!estadoUI.camadaRedimensionando
            );
        }
    }, [todosItens, estadoUI.tokenRedimensionando, estadoUI.camadaRedimensionando]);

    const desenharSelecoes = useCallback(
        (contexto: CanvasRenderingContext2D) => {
            const { zoom, tokensSelecionados, tokenSelecionado, camadasSelecionadas, camadaSelecionada, areaSelecao } = estadoUI;
            if (estadoUI.tokenSendoArrastado || estadoUI.camadaSendoArrastada) return;

            // Seleção de tokens
            if (tokensSelecionados.length > 0) {
                desenharSelecaoDeItens(contexto, tokensSelecionados, 0, 'token', zoom, isMaster);
            } else if (tokenSelecionado !== null && !estadoUI.tokenSendoArrastado && !estadoUI.camadaSendoArrastada) {
                const item = itensFrameRef.current[tokenSelecionado];
                if (item && !item.bloqueado && (!item.oculto || isMaster)) {
                    desenharSelecao(
                        contexto,
                        {
                            x: item.posicaoTela.x,
                            y: item.posicaoTela.y,
                            largura: item.tamanhoTela.larguraTela,
                            altura: item.tamanhoTela.alturaTela,
                        },
                        zoom,
                        1,
                        true,
                        item.escala,
                        item.rotacao || 0,
                        !!estadoUI.tokenRedimensionando
                    );
                }
            }

            // Seleção de camadas de névoa
            const offsetCamadas = tokensInfo.length;
            if (camadasSelecionadas.length > 0) {
                desenharSelecaoDeItens(contexto, camadasSelecionadas, offsetCamadas, 'nevoa', zoom, isMaster);
            } else if (camadaSelecionada !== null && !estadoUI.camadaSendoArrastada && !estadoUI.tokenSendoArrastado) {
                const item = itensFrameRef.current[offsetCamadas + camadaSelecionada];
                if (item && !item.bloqueado) {
                    desenharSelecao(
                        contexto,
                        {
                            x: item.posicaoTela.x,
                            y: item.posicaoTela.y,
                            largura: item.tamanhoTela.larguraTela,
                            altura: item.tamanhoTela.alturaTela,
                        },
                        zoom,
                        1,
                        true,
                        item.escala,
                        0,
                        !!estadoUI.camadaRedimensionando
                    );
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
        [estadoUI, todosItens, tokensInfo.length, isMaster, desenharSelecaoDeItens]
    );

    const desenharArrastoRemoto = useCallback(
        (contexto: CanvasRenderingContext2D) => {
            if (arrastosRemotos && Object.keys(arrastosRemotos).length > 0) {
                Object.entries(arrastosRemotos).forEach(([tokenId, arrasto]: [string, any]) => {
                    const tokenIndex = tokensLocal.findIndex((t: Token) => t.id === tokenId);
                    if (tokenIndex === -1) return;
                    const tokenInfo = todosItens[tokenIndex];
                    if (!tokenInfo || tokenInfo.bloqueado) return;
                    if (!isMaster && tokenInfo.oculto) return;
                    const pos = interpolacao.getDisplayPosition(tokenId);
                    const tela = pos ? worldToScreen(pos.x, pos.y, estadoUI.zoom, estadoUI.position) : tokenInfo.posicaoTela;
                    desenharBordaDeArrasto(
                        contexto,
                        tela.x,
                        tela.y,
                        tokenInfo.tamanhoTela.larguraTela,
                        tokenInfo.tamanhoTela.alturaTela,
                        arrasto.nome,
                        arrasto.cor,
                        tokenInfo.rotacao || 0
                    );
                });
            }
        },
        [arrastosRemotos, tokensLocal, todosItens, isMaster, interpolacao, estadoUI.zoom, estadoUI.position]
    );

    const renderizarTudo = useCallback(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;

        interpolacao.tick(performance.now());
        if (interpolacao.temAnimacoes()) agendarRender();

        {
            const preview = dragPreviewRef.current;
            if (!preview) {
                itensFrameRef.current = todosItens;
            } else {
                const z = estadoUI.zoom;
                const p = estadoUI.position;
                itensFrameRef.current = todosItens.map((it: any, i: number) => {
                    const pv = preview[i];
                    if (!pv || it.tipo !== 'token' || (pv.x === it.x && pv.y === it.y)) return it;
                    return { ...it, x: pv.x, y: pv.y, posicaoTela: { x: pv.x * z + p.x, y: pv.y * z + p.y } };
                });
            }
        }

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const { width: widthCSS, height: heightCSS } = containerSizeRef.current;

        if (canvas.width !== widthCSS * dpr || canvas.height !== heightCSS * dpr) {
            canvas.width = widthCSS * dpr;
            canvas.height = heightCSS * dpr;
            canvas.style.width = widthCSS + 'px';
            canvas.style.height = heightCSS + 'px';
        }

        const contexto = pegarContextoCanvas();
        if (!contexto) return;

        contexto.clearRect(0, 0, canvas.width, canvas.height);
        contexto.setTransform(dpr, 0, 0, dpr, 0, 0);

        const __m: Record<string, number> = {};
        const __t = (nome: string, fn: () => void) => { const a = performance.now(); fn(); __m[nome] = performance.now() - a; };
        const __ini = performance.now();

        __t('grade', () => desenharGrade());
        __t('tokens', () => renderizarTokens(contexto, itensFrameRef.current, tokensInfo, isMaster));
        __t('arrastoProprio', () => desenharArrastoProprio(contexto));
        __t('selecoes', () => desenharSelecoes(contexto));
        __t('arrastoRemoto', () => desenharArrastoRemoto(contexto));
        __t('nevoa', () => nevoa.renderizarNevoa(contexto, estadoUI.zoom, estadoUI.position));

        const __tot = performance.now() - __ini;
        const __w: any = window as any;
        __w.__perf = __w.__perf || { n: 0, lentos: 0, max: 0, soma: {} as Record<string, number>, piorQuadro: null as any, ult: performance.now() };
        const __p = __w.__perf;
        __p.n++;
        for (const k in __m) __p.soma[k] = (__p.soma[k] || 0) + __m[k];
        if (__tot > 16) __p.lentos++;
        if (__tot > __p.max) { __p.max = __tot; __p.piorQuadro = { ...__m }; }
        if (performance.now() - __p.ult > 2000) {
            if (__p.lentos > 0) {
                const med: Record<string, string> = {};
                for (const k in __p.soma) med[k] = (__p.soma[k] / __p.n).toFixed(2);
                console.log('[PERF render] quadros=' + __p.n + ' lentos(>16ms)=' + __p.lentos + ' maxTotal=' + __p.max.toFixed(1) + 'ms medias(ms)=', JSON.stringify(med), 'piorQuadro=', JSON.stringify(Object.fromEntries(Object.entries(__p.piorQuadro).map(([k, v]) => [k, +(v as number).toFixed(1)]))));
            }
            __w.__perf = { n: 0, lentos: 0, max: 0, soma: {}, piorQuadro: null, ult: performance.now() };
        }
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

    useEffect(() => {
        renderCallbackRef.current = renderizarTudo;
    }, [renderizarTudo]);

    useEffect(() => {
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

    useEffect(() => {
        if (estadoUI.menuContexto.aberto) {
            menuAbertoTimestampRef.current = Date.now();
        }
    }, [estadoUI.menuContexto.aberto]);

    const { handleWheel, handleDragOver } = useEventosMouse(
        estadoUI,
        despacharUI,
        containerRef,
        inicioArrastoRef,
        limitarPosicaoMapa,
        calcularZoomMinimo
    );

    const handleTrazerParaFrente = useCallback(
        (tokenId: string): Promise<void> => enfileirarPorToken(tokenId, async () => {
            const token = tokensLocalRef.current.find(
                (t: Token) => t.id === tokenId || t.tokenId === tokenId
            );
            if (!token) return;

            const novoZIndex = getMaxZIndex(tokensLocalRef.current) + 1;
            const expectedUpdatedAt = token.updatedAt;
            console.log('[LOG zindex] ini', tokenId.slice(-6), 'esperado=', expectedUpdatedAt, Math.round(performance.now()));

            patchTokenLocal(tokenId, { zIndex: novoZIndex });

            const resultado = await atualizarComVersao(
                tokenId,
                { zIndex: novoZIndex },
                expectedUpdatedAt
            );

            console.log('[LOG zindex] fim', tokenId.slice(-6), 'ok=', resultado?.ok, 'novo=', resultado?.data?.updatedAt, Math.round(performance.now()));
            if (resultado?.ok) {
                if (resultado.data?.updatedAt) {
                    patchTokenLocal(tokenId, { updatedAt: resultado.data.updatedAt });
                }
                emitirSeOnline(() => emitirTokenZIndexChangedComHistorico(tokenId, novoZIndex));
            } else if (resultado?.code === 'STALE_WRITE' && resultado.current) {
                console.warn('[handleTrazerParaFrente] STALE_WRITE — resincronizado');
                console.log('[LOG zindex] 409', tokenId.slice(-6), 'banco=', resultado.current?.updatedAt);
                patchTokenLocal(tokenId, resultado.current);
            } else {
                console.error('[handleTrazerParaFrente] falha ao persistir z-index', resultado);
            }
        }),
        [
            enfileirarPorToken,
            tokensLocalRef,
            patchTokenLocal,
            atualizarTokenComHistorico,
            emitirSeOnline,
            emitirTokenZIndexChangedComHistorico,
        ]
    );

    const commonProps = useMemo(() => {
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
            dragPreviewRef,
            agendarRender,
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

    let handleMouseDown: any, handleMouseMove: any, handleMouseUp: any;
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
        (actionFn: () => any, successMsg: string, emptyMsg: string) => {
            return () => {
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
        () => createHistoryHandler(handleUndoTokens, 'Ação desfeita', 'Nada para desfazer'),
        [createHistoryHandler, handleUndoTokens]
    );

    const handleRedo = useMemo(
        () => createHistoryHandler(handleRedoTokens, 'Ação refeita', 'Nada para refazer'),
        [createHistoryHandler, handleRedoTokens]
    );

    const handleDeleteSelecionados = useCallback(() => {
        const ids = estadoUI.tokensSelecionados
            .map((idx: number) => tokensLocal[idx]?.id)
            .filter((id: string | undefined) => !!id) as string[];
        excluirTokensEmLote(
            ids,
            isMaster,
            deletarToken,
            setTokensLocal,
            socket,
            emitirTokenDeletedComHistorico,
            despacharUI,
            undefined
        );
    }, [estadoUI.tokensSelecionados, tokensLocal, isMaster, deletarToken, setTokensLocal, socket, emitirTokenDeletedComHistorico, despacharUI]);

    useAtalhosTeclado(handleUndo, handleRedo, handleDeleteSelecionados);

    useEffect(() => {
        pegarContextoCanvas();
        return () => {
            contextRef.current = null;
        };
    }, [pegarContextoCanvas]);

    // Também redesenha quando o container muda de tamanho (tamanhoContainer),
    // para o canvas acompanhar o redimensionamento da janela.
    useEffect(() => {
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
        tamanhoContainer,
    ]);

    useEffect(() => {
        if (estadoUI.ui.mostrarFeedback) {
            const timer = setTimeout(() => {
                despacharUI({ type: 'RESET_UI_FEEDBACK' });
            }, 500);
            return () => clearTimeout(timer);
        }
    }, [estadoUI.ui.mostrarFeedback, despacharUI]);

    const handlersRef = useRef({ handleWheel, handleMouseDown, handleMouseMove, handleMouseUp });
    handlersRef.current = { handleWheel, handleMouseDown, handleMouseMove, handleMouseUp };

    useEffect(() => {
        const container = containerRef.current;
        if (!container) return;

        const __w: any = window as any;
        __w.__lr = (__w.__lr || 0) + 1;
        console.log('[PERF listeners] registro #' + __w.__lr + ' isMobile=' + isMobile);

        const onWheel = (e: Event) => handlersRef.current.handleWheel(e as any);
        const onDown = (e: Event) => handlersRef.current.handleMouseDown(e as any);
        const onMove = (e: Event) => handlersRef.current.handleMouseMove(e as any);
        const onUp = (e: Event) => handlersRef.current.handleMouseUp(e as any);

        container.addEventListener('wheel', onWheel, { passive: false });

        if (isMobile) {
            container.addEventListener('touchstart', onDown, { passive: false });
            container.addEventListener('touchmove', onMove, { passive: false });
            container.addEventListener('touchend', onUp, { passive: false });
            container.addEventListener('touchcancel', onUp, { passive: false });
        } else {
            container.addEventListener('mousedown', onDown);
            window.addEventListener('mousemove', onMove);
            window.addEventListener('mouseup', onUp);
        }

        return () => {
            container.removeEventListener('wheel', onWheel);

            if (isMobile) {
                container.removeEventListener('touchstart', onDown);
                container.removeEventListener('touchmove', onMove);
                container.removeEventListener('touchend', onUp);
                container.removeEventListener('touchcancel', onUp);
            } else {
                container.removeEventListener('mousedown', onDown);
                window.removeEventListener('mousemove', onMove);
                window.removeEventListener('mouseup', onUp);
            }
        };
    }, [isMobile, isClient]);

    useEffect(() => {
        if (!estadoUI.menuContexto.aberto) return;

        const handleClickFora = (event: MouseEvent) => {
            if (event.button === 2) return;
            if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
                despacharUI({ type: 'CLOSE_CONTEXT_MENU' });
            }
        };

        document.addEventListener('mousedown', handleClickFora);
        document.addEventListener('touchstart', handleClickFora as EventListener);
        return () => {
            document.removeEventListener('mousedown', handleClickFora);
            document.removeEventListener('touchstart', handleClickFora as EventListener);
        };
    }, [estadoUI.menuContexto.aberto, despacharUI]);

    useEffect(() => {
        const bloquearMenu = (e: Event) => e.preventDefault();
        document.addEventListener('contextmenu', bloquearMenu);
        return () => document.removeEventListener('contextmenu', bloquearMenu);
    }, []);

    useEffect(() => {
        const idsTokens = new Set(tokensLocal.map((t: Token) => t.id));
        cacheImagens.current.forEach((_, id) => {
            if (!idsTokens.has(id)) {
                cacheImagens.current.delete(id);
            }
        });
    }, [tokensLocal]);

    useEffect(() => {
        return () => {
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

    let barraLateralContent = null;
    if (isMaster) {
        barraLateralContent = React.createElement(React.Fragment, null,
            React.createElement(BarraLateral, {
                onAbrirModal: () => setModalTokenAberto((prev) => !prev),
                onAbrirModalNevoa: (event: React.MouseEvent) => {
                    const rect = event.currentTarget.getBoundingClientRect();
                    setMenuNevoaPosicao({ x: rect.right, y: rect.top });
                    setMenuNevoaAberto(true);
                },
                modoDesenhoAtivo: nevoa.modoDesenho,
            }),
            React.createElement(TokenModal, {
                open: modalTokenAberto,
                onClose: () => setModalTokenAberto(false)
            })
        );
    }

    const canvasElement = React.createElement(CanvasDesenho, { canvasRef: canvasRef });

    const gridContainerChildren = [
        barraLateralContent ? React.cloneElement(barraLateralContent as React.ReactElement, { key: 'barra-lateral' }) : null,
        canvasElement ? React.cloneElement(canvasElement as React.ReactElement, { key: 'canvas-desenho' }) : null,
        RotateButton ? React.cloneElement(RotateButton as React.ReactElement, { key: 'botao-rotacao' }) : null,
    ].filter(Boolean);

    const gridContainerProps = {
        containerRef: containerRef,
        isDragging: estadoUI.ui.isDragging,
        onDragOver: handleDragOver,
        sx: { width: '100%', height: '100%' },
        children: gridContainerChildren
    };

    let menuContextoToken;
    if (estadoUI.menuContexto.aberto) {
        let estaOculto = false;
        let estaBloqueado = false;
        if (estadoUI.menuContexto.tipo === 'nevoa') {
            estaBloqueado = estadoUI.camadasBloqueadas && estadoUI.camadasBloqueadas[estadoUI.menuContexto.camadaId as string] === true;
        } else {
            estaOculto = estadoUI.visibilidadeTokens[estadoUI.menuContexto.tokenId as string] === true;
            estaBloqueado = estadoUI.tokensBloqueados[estadoUI.menuContexto.tokenId as string] === true;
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
            onFechar: () => despacharUI({ type: 'CLOSE_CONTEXT_MENU' }),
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

    let modalNevoaElement = null;
    if (isMaster) {
        modalNevoaElement = React.createElement(ModalNevoa, {
            aberto: menuNevoaAberto,
            onClose: () => setMenuNevoaAberto(false),
            posicao: menuNevoaPosicao,
            modoDesenho: nevoa.modoDesenho,
            ativarModoDesenho: nevoa.ativarModoDesenho,
            desativarModoDesenho: nevoa.desativarModoDesenho,
            limparTudo: nevoa.limparTudo,
            desfazer: nevoa.desfazer,
        });
    }

    return React.createElement(React.Fragment, null,
        React.createElement(GridContainer as any, gridContainerProps),
        menuContextoToken,
        modalNevoaElement
    );
}

export default TabletopGrid;