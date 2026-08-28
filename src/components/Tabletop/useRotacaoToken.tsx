import React, { useMemo, useRef, useCallback, useEffect } from 'react';
import { Box } from '@mui/material';
import RotateRightIcon from '@mui/icons-material/RotateRight';

export function anguloRotacaoCanvas(rotacaoGraus: number, contexto: string = 'selecao'): number {
    if (!rotacaoGraus || rotacaoGraus === 0) return 0;
    const fator = contexto === 'token' ? -1 : 1;
    return (fator * rotacaoGraus * Math.PI) / 180;
}

type TokenInfo = {
    id: string;
    posicaoTela: { x: number; y: number };
    tamanhoTela: { larguraTela: number; alturaTela: number };
    rotacao?: number;
    bloqueado: boolean;
    [key: string]: any;
};

interface UseRotacaoTokenProps {
    tokenSelecionado: number | null;
    zoom: number;
    tokensInfo: TokenInfo[];
    onGirar: (id: string, angulo: number) => void;
    containerRef: React.RefObject<HTMLDivElement | null>;
    arrastando: boolean;
}

export function useRotacaoToken({
    tokenSelecionado,
    zoom,
    tokensInfo,
    onGirar,
    containerRef,
    arrastando
}: UseRotacaoTokenProps) {
    const arrastandoRef = useRef<boolean>(false);
    const ultimoRef = useRef<number>(0);
    const centroRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
    const idRef = useRef<string | null>(null);
    const posRef = useRef<{
        x: number;
        y: number;
        size: number;
        rot: number;
        offY: number;
    } | null>(null);
    const btnRef = useRef<HTMLDivElement | null>(null);

    const pos = useMemo(() => {
        if (tokenSelecionado === null || tokenSelecionado === undefined) {
            posRef.current = null;
            return null;
        }
        const t = tokensInfo[tokenSelecionado];
        if (!t || t.bloqueado) {
            posRef.current = null;
            return null;
        }

        const tx = t.posicaoTela.x;
        const ty = t.posicaoTela.y;
        const tw = t.tamanhoTela.larguraTela;
        const th = t.tamanhoTela.alturaTela;

        idRef.current = t.id;
        const cx = tx + tw / 2;
        const cy = ty + th / 2;
        let vpX = cx;
        let vpY = cy;
        if (containerRef?.current) {
            const r = containerRef.current.getBoundingClientRect();
            vpX = cx + r.left;
            vpY = cy + r.top;
        }
        centroRef.current = { x: vpX, y: vpY };

        const size = Math.max(24, Math.min(44, Math.min(tw, th) * 0.3));
        const relX = tx + tw / 2 - size / 2;
        const relY = ty - size - 6;

        const novaPos = {
            x: relX,
            y: relY,
            size,
            rot: t.rotacao || 0,
            offY: (ty + th / 2) - (relY + size / 2),
        };
        posRef.current = novaPos;
        return novaPos;
    }, [tokenSelecionado, zoom, tokensInfo, containerRef]);

    const botaoAtivo = pos !== null && !arrastando;

    const getSnap = useCallback((clientX: number, clientY: number): number => {
        const c = centroRef.current;
        const dx = clientX - c.x;
        const dy = clientY - c.y;
        let angle = Math.atan2(dx, -dy) * (180 / Math.PI);
        let snap = Math.round(angle / 15) * 15;
        if (snap > 180) snap -= 360;
        else if (snap <= -180) snap += 360;
        return snap;
    }, []);

    const onDown = useCallback((e: React.MouseEvent | React.TouchEvent) => {
        e.stopPropagation();
        e.preventDefault();
        arrastandoRef.current = true;

        const cx = 'touches' in e ? e.touches[0].clientX : e.clientX;
        const cy = 'touches' in e ? e.touches[0].clientY : e.clientY;
        const snap = getSnap(cx, cy);

        if (snap !== ultimoRef.current && idRef.current && onGirar) {
            ultimoRef.current = snap;
            onGirar(idRef.current, snap);
        }
    }, [onGirar, getSnap]);

    const onMove = useCallback((e: MouseEvent | TouchEvent) => {
        if (!arrastandoRef.current) return;
        const cx = 'touches' in e ? e.touches[0].clientX : e.clientX;
        const cy = 'touches' in e ? e.touches[0].clientY : e.clientY;
        const snap = getSnap(cx, cy);

        if (snap !== ultimoRef.current && idRef.current && onGirar) {
            ultimoRef.current = snap;
            onGirar(idRef.current, snap);
        }
    }, [onGirar, getSnap]);

    const onUp = useCallback(() => {
        arrastandoRef.current = false;
    }, []);

    useEffect(() => {
        if (!botaoAtivo) return;
        const mv = (e: MouseEvent | TouchEvent) => onMove(e);
        const up = () => onUp();
        document.addEventListener('mousemove', mv as EventListener);
        document.addEventListener('mouseup', up);
        document.addEventListener('touchmove', mv as EventListener, { passive: false });
        document.addEventListener('touchend', up);
        return () => {
            document.removeEventListener('mousemove', mv as EventListener);
            document.removeEventListener('mouseup', up);
            document.removeEventListener('touchmove', mv as EventListener);
            document.removeEventListener('touchend', up);
        };
    }, [botaoAtivo, onMove, onUp]);

    useEffect(() => {
        const el = btnRef.current;
        if (!el || !botaoAtivo) return;

        const down = (e: MouseEvent | TouchEvent) => {
            e.stopPropagation();
            e.stopImmediatePropagation();
            e.preventDefault();
            arrastandoRef.current = true;

            const cx = 'touches' in e ? e.touches[0].clientX : e.clientX;
            const cy = 'touches' in e ? e.touches[0].clientY : e.clientY;
            const snap = getSnap(cx, cy);

            if (snap !== ultimoRef.current && idRef.current && onGirar) {
                ultimoRef.current = snap;
                onGirar(idRef.current, snap);
            }
        };

        el.addEventListener('mousedown', down as EventListener, true);
        el.addEventListener('touchstart', down as EventListener, { capture: true, passive: false });
        return () => {
            el.removeEventListener('mousedown', down as EventListener, true);
            el.removeEventListener('touchstart', down as EventListener, { capture: true });
        };
    }, [botaoAtivo, getSnap, onGirar]);

    const btn = botaoAtivo && pos ? (
        <Box
            ref={btnRef}
            sx={{
                position: 'absolute',
                left: pos.x,
                top: pos.y,
                width: pos.size,
                height: pos.size,
                borderRadius: '50%',
                backgroundColor: 'rgba(255,152,0,0.95)',
                border: '2px solid rgba(255,152,0,0.9)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'grab',
                zIndex: 1000,
                pointerEvents: 'auto',
                boxShadow: '0 0 6px rgba(0,0,0,0.3)',
                userSelect: 'none',
                touchAction: 'none',
                transform: `rotate(${pos.rot}deg)`,
                transformOrigin: `50% calc(50% + ${pos.offY}px)`,
                '&:active': {
                    cursor: 'grabbing',
                    backgroundColor: 'rgba(255,152,0,0.5)',
                },
            }}
        >
            <RotateRightIcon sx={{
                fontSize: pos.size * 0.6,
                color: '#fff',
                pointerEvents: 'none',
                transform: `rotate(${-pos.rot}deg)`,
            }} />
        </Box>
    ) : null;

    return { RotateButton: btn };
}